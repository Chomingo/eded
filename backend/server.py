from fastapi import FastAPI, APIRouter, HTTPException, Depends, UploadFile, File, Form, Request, Response
from fastapi.responses import FileResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import asyncio
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone, timedelta
import hashlib
import json
import aiofiles
import zipfile
import shutil
import jwt
import bcrypt
import resend

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Resend setup
resend.api_key = os.environ.get('RESEND_API_KEY', '')
SENDER_EMAIL = os.environ.get('SENDER_EMAIL', 'onboarding@resend.dev')

# JWT Config
JWT_SECRET = os.environ.get('JWT_SECRET', 'minelaunch-secret-key-change-in-production')
JWT_ALGORITHM = "HS256"
JWT_EXPIRATION_HOURS = 168  # 7 days

# Upload paths
UPLOAD_DIR = Path("/app/uploads")
MODPACKS_DIR = UPLOAD_DIR / "modpacks"
LAUNCHERS_DIR = UPLOAD_DIR / "launchers"
MODPACKS_DIR.mkdir(parents=True, exist_ok=True)
LAUNCHERS_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="MineLaunch API", version="1.0.0")
api_router = APIRouter(prefix="/api")

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# ==================== MODELS ====================

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None
    role: str = "user"
    created_at: datetime

class LauncherCreate(BaseModel):
    name: str
    description: Optional[str] = ""
    logo_url: Optional[str] = ""
    background_url: Optional[str] = ""

class LauncherUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    logo_url: Optional[str] = None
    background_url: Optional[str] = None
    is_public: Optional[bool] = None
    maintenance: Optional[bool] = None

class LauncherResponse(BaseModel):
    launcher_id: str
    user_id: str
    name: str
    description: str
    logo_url: str
    background_url: str
    is_public: bool
    maintenance: bool
    download_count: int
    pages_data: Dict[str, Any]
    config_ini: Dict[str, Any]
    created_at: datetime
    updated_at: datetime

class PageCreate(BaseModel):
    launcher_id: str
    page_id: str
    name: str
    icon: Optional[str] = "Home"
    background_url: Optional[str] = ""
    elements: List[Dict[str, Any]] = []

class CategoryCreate(BaseModel):
    launcher_id: str
    name: str
    minecraft_version: str
    loader: str = "vanilla"  # vanilla, forge, fabric
    java_version: int = 17
    server_ip: Optional[str] = ""
    server_port: int = 25565

class CategoryResponse(BaseModel):
    category_id: str
    launcher_id: str
    name: str
    minecraft_version: str
    loader: str
    java_version: int
    server_ip: str
    server_port: int
    maintenance: bool
    current_version: str
    modpack_hash: str
    created_at: datetime

class ModpackUpload(BaseModel):
    category_id: str
    version: str
    changelog: Optional[str] = ""

class EmailRequest(BaseModel):
    recipient_email: EmailStr
    subject: str
    html_content: str

class AdminUserUpdate(BaseModel):
    role: Optional[str] = None
    is_banned: Optional[bool] = None

# ==================== AUTH HELPERS ====================

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode(), hashed.encode())

def create_jwt_token(user_id: str, email: str) -> str:
    payload = {
        "user_id": user_id,
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRATION_HOURS)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(request: Request) -> dict:
    # Check cookie first, then Authorization header
    token = request.cookies.get("session_token")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]
    
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    # Check if it's an Emergent session token
    session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if session:
        expires_at = session.get("expires_at")
        if isinstance(expires_at, str):
            expires_at = datetime.fromisoformat(expires_at)
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at < datetime.now(timezone.utc):
            raise HTTPException(status_code=401, detail="Session expired")
        
        user = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    
    # Try JWT token
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user = await db.users.find_one({"user_id": payload["user_id"]}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

async def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") not in ["admin", "developer"]:
        raise HTTPException(status_code=403, detail="Admin access required")
    return user

# ==================== AUTH ROUTES ====================

@api_router.post("/auth/register")
async def register(data: UserCreate, response: Response):
    existing = await db.users.find_one({"email": data.email}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    user_doc = {
        "user_id": user_id,
        "email": data.email,
        "name": data.name,
        "password_hash": hash_password(data.password),
        "picture": "",
        "role": "user",
        "is_banned": False,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.users.insert_one(user_doc)
    
    token = create_jwt_token(user_id, data.email)
    response.set_cookie(
        key="session_token", value=token, httponly=True,
        secure=True, samesite="none", path="/", max_age=JWT_EXPIRATION_HOURS*3600
    )
    
    del user_doc["password_hash"]
    user_doc.pop("_id", None)
    return {"user": user_doc, "token": token}

@api_router.post("/auth/login")
async def login(data: UserLogin, response: Response):
    user = await db.users.find_one({"email": data.email}, {"_id": 0})
    if not user or not verify_password(data.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    if user.get("is_banned"):
        raise HTTPException(status_code=403, detail="Account is banned")
    
    token = create_jwt_token(user["user_id"], data.email)
    response.set_cookie(
        key="session_token", value=token, httponly=True,
        secure=True, samesite="none", path="/", max_age=JWT_EXPIRATION_HOURS*3600
    )
    
    user.pop("password_hash", None)
    return {"user": user, "token": token}

@api_router.post("/auth/session")
async def emergent_session(request: Request, response: Response):
    """Process Emergent OAuth session_id"""
    body = await request.json()
    session_id = body.get("session_id")
    
    if not session_id:
        raise HTTPException(status_code=400, detail="session_id required")
    
    # Exchange session_id for user data
    import requests
    try:
        resp = requests.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers={"X-Session-ID": session_id}
        )
        if resp.status_code != 200:
            raise HTTPException(status_code=401, detail="Invalid session")
        
        data = resp.json()
    except Exception as e:
        logger.error(f"Emergent auth error: {e}")
        raise HTTPException(status_code=500, detail="Auth service error")
    
    # Find or create user
    user = await db.users.find_one({"email": data["email"]}, {"_id": 0})
    if not user:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        user = {
            "user_id": user_id,
            "email": data["email"],
            "name": data.get("name", "User"),
            "picture": data.get("picture", ""),
            "role": "user",
            "is_banned": False,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.users.insert_one(user)
        user.pop("_id", None)
    else:
        user_id = user["user_id"]
        # Update user info
        await db.users.update_one(
            {"user_id": user_id},
            {"$set": {"name": data.get("name", user["name"]), "picture": data.get("picture", "")}}
        )
    
    if user.get("is_banned"):
        raise HTTPException(status_code=403, detail="Account is banned")
    
    # Store session
    session_token = data.get("session_token", f"session_{uuid.uuid4().hex}")
    expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    await db.user_sessions.insert_one({
        "user_id": user_id,
        "session_token": session_token,
        "expires_at": expires_at.isoformat(),
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    
    response.set_cookie(
        key="session_token", value=session_token, httponly=True,
        secure=True, samesite="none", path="/", max_age=7*24*3600
    )
    
    user.pop("password_hash", None)
    return {"user": user, "token": session_token}

@api_router.get("/auth/me")
async def get_me(user: dict = Depends(get_current_user)):
    user.pop("password_hash", None)
    return user

@api_router.post("/auth/logout")
async def logout(request: Request, response: Response):
    token = request.cookies.get("session_token")
    if token:
        await db.user_sessions.delete_one({"session_token": token})
    response.delete_cookie("session_token", path="/")
    return {"message": "Logged out"}

# ==================== LAUNCHER ROUTES ====================

@api_router.post("/launchers", response_model=LauncherResponse)
async def create_launcher(data: LauncherCreate, user: dict = Depends(get_current_user)):
    launcher_id = f"launcher_{uuid.uuid4().hex[:12]}"
    now = datetime.now(timezone.utc).isoformat()
    
    # Default pages_data structure
    default_pages = {
        "pages": [
            {
                "page_id": "home",
                "name": "Inicio",
                "icon": "Home",
                "background_url": "",
                "elements": []
            }
        ],
        "sidebar": {
            "logo_url": data.logo_url or "",
            "width": 200
        },
        "theme": {
            "primary_color": "#6366f1",
            "background_color": "#09090b",
            "text_color": "#fafafa"
        }
    }
    
    default_config = {
        "general": {
            "name": data.name,
            "version": "1.0.0",
            "java_path": "auto"
        },
        "minecraft": {
            "ram_min": 2048,
            "ram_max": 4096
        }
    }
    
    launcher = {
        "launcher_id": launcher_id,
        "user_id": user["user_id"],
        "name": data.name,
        "description": data.description or "",
        "logo_url": data.logo_url or "",
        "background_url": data.background_url or "",
        "is_public": False,
        "maintenance": False,
        "download_count": 0,
        "pages_data": default_pages,
        "config_ini": default_config,
        "created_at": now,
        "updated_at": now
    }
    
    await db.launchers.insert_one(launcher)
    launcher.pop("_id", None)
    return launcher

@api_router.get("/launchers")
async def get_my_launchers(user: dict = Depends(get_current_user)):
    launchers = await db.launchers.find(
        {"user_id": user["user_id"]}, {"_id": 0}
    ).to_list(100)
    return {"launchers": launchers}

@api_router.get("/launchers/public")
async def get_public_launchers():
    launchers = await db.launchers.find(
        {"is_public": True, "maintenance": False}, {"_id": 0}
    ).to_list(100)
    return {"launchers": launchers}

@api_router.get("/launchers/{launcher_id}")
async def get_launcher(launcher_id: str):
    launcher = await db.launchers.find_one({"launcher_id": launcher_id}, {"_id": 0})
    if not launcher:
        raise HTTPException(status_code=404, detail="Launcher not found")
    return launcher

@api_router.put("/launchers/{launcher_id}")
async def update_launcher(launcher_id: str, data: LauncherUpdate, user: dict = Depends(get_current_user)):
    launcher = await db.launchers.find_one({"launcher_id": launcher_id}, {"_id": 0})
    if not launcher:
        raise HTTPException(status_code=404, detail="Launcher not found")
    
    if launcher["user_id"] != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    
    update_data = {k: v for k, v in data.model_dump().items() if v is not None}
    update_data["updated_at"] = datetime.now(timezone.utc).isoformat()
    
    await db.launchers.update_one({"launcher_id": launcher_id}, {"$set": update_data})
    
    updated = await db.launchers.find_one({"launcher_id": launcher_id}, {"_id": 0})
    return updated

@api_router.delete("/launchers/{launcher_id}")
async def delete_launcher(launcher_id: str, user: dict = Depends(get_current_user)):
    launcher = await db.launchers.find_one({"launcher_id": launcher_id}, {"_id": 0})
    if not launcher:
        raise HTTPException(status_code=404, detail="Launcher not found")
    
    if launcher["user_id"] != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    
    await db.launchers.delete_one({"launcher_id": launcher_id})
    await db.categories.delete_many({"launcher_id": launcher_id})
    return {"message": "Launcher deleted"}

# ==================== BUILDER ROUTES ====================

@api_router.put("/launchers/{launcher_id}/pages")
async def update_launcher_pages(launcher_id: str, request: Request, user: dict = Depends(get_current_user)):
    launcher = await db.launchers.find_one({"launcher_id": launcher_id}, {"_id": 0})
    if not launcher:
        raise HTTPException(status_code=404, detail="Launcher not found")
    
    if launcher["user_id"] != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    
    pages_data = await request.json()
    await db.launchers.update_one(
        {"launcher_id": launcher_id},
        {"$set": {"pages_data": pages_data, "updated_at": datetime.now(timezone.utc).isoformat()}}
    )
    return {"message": "Pages updated", "pages_data": pages_data}

@api_router.put("/launchers/{launcher_id}/config")
async def update_launcher_config(launcher_id: str, request: Request, user: dict = Depends(get_current_user)):
    launcher = await db.launchers.find_one({"launcher_id": launcher_id}, {"_id": 0})
    if not launcher:
        raise HTTPException(status_code=404, detail="Launcher not found")
    
    if launcher["user_id"] != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    
    config_ini = await request.json()
    await db.launchers.update_one(
        {"launcher_id": launcher_id},
        {"$set": {"config_ini": config_ini, "updated_at": datetime.now(timezone.utc).isoformat()}}
    )
    return {"message": "Config updated", "config_ini": config_ini}

# ==================== CATEGORY ROUTES ====================

@api_router.post("/categories")
async def create_category(data: CategoryCreate, user: dict = Depends(get_current_user)):
    launcher = await db.launchers.find_one({"launcher_id": data.launcher_id}, {"_id": 0})
    if not launcher:
        raise HTTPException(status_code=404, detail="Launcher not found")
    
    if launcher["user_id"] != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    
    category_id = f"cat_{uuid.uuid4().hex[:12]}"
    now = datetime.now(timezone.utc).isoformat()
    
    category = {
        "category_id": category_id,
        "launcher_id": data.launcher_id,
        "name": data.name,
        "minecraft_version": data.minecraft_version,
        "loader": data.loader,
        "java_version": data.java_version,
        "server_ip": data.server_ip or "",
        "server_port": data.server_port,
        "maintenance": False,
        "current_version": "0.0.0",
        "modpack_hash": "",
        "created_at": now,
        "updated_at": now
    }
    
    await db.categories.insert_one(category)
    category.pop("_id", None)
    return category

@api_router.get("/categories/launcher/{launcher_id}")
async def get_launcher_categories(launcher_id: str):
    categories = await db.categories.find({"launcher_id": launcher_id}, {"_id": 0}).to_list(100)
    return {"categories": categories}

@api_router.get("/categories/{category_id}")
async def get_category(category_id: str):
    category = await db.categories.find_one({"category_id": category_id}, {"_id": 0})
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    return category

@api_router.put("/categories/{category_id}")
async def update_category(category_id: str, request: Request, user: dict = Depends(get_current_user)):
    category = await db.categories.find_one({"category_id": category_id}, {"_id": 0})
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    
    launcher = await db.launchers.find_one({"launcher_id": category["launcher_id"]}, {"_id": 0})
    if launcher["user_id"] != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    
    update_data = await request.json()
    update_data["updated_at"] = datetime.now(timezone.utc).isoformat()
    
    await db.categories.update_one({"category_id": category_id}, {"$set": update_data})
    updated = await db.categories.find_one({"category_id": category_id}, {"_id": 0})
    return updated

@api_router.delete("/categories/{category_id}")
async def delete_category(category_id: str, user: dict = Depends(get_current_user)):
    category = await db.categories.find_one({"category_id": category_id}, {"_id": 0})
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    
    launcher = await db.launchers.find_one({"launcher_id": category["launcher_id"]}, {"_id": 0})
    if launcher["user_id"] != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    
    await db.categories.delete_one({"category_id": category_id})
    
    # Delete modpack files
    modpack_dir = MODPACKS_DIR / category_id
    if modpack_dir.exists():
        shutil.rmtree(modpack_dir)
    
    return {"message": "Category deleted"}

# ==================== MODPACK ROUTES ====================

@api_router.post("/modpacks/upload")
async def upload_modpack(
    category_id: str = Form(...),
    version: str = Form(...),
    changelog: str = Form(""),
    file: UploadFile = File(...),
    user: dict = Depends(get_current_user)
):
    category = await db.categories.find_one({"category_id": category_id}, {"_id": 0})
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    
    launcher = await db.launchers.find_one({"launcher_id": category["launcher_id"]}, {"_id": 0})
    if launcher["user_id"] != user["user_id"] and user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    
    if not file.filename.endswith('.zip'):
        raise HTTPException(status_code=400, detail="Only ZIP files allowed")
    
    # Create modpack directory
    modpack_dir = MODPACKS_DIR / category_id
    modpack_dir.mkdir(parents=True, exist_ok=True)
    
    # Save file
    file_path = modpack_dir / f"modpack_{version}.zip"
    content = await file.read()
    
    # Calculate hash
    file_hash = hashlib.sha256(content).hexdigest()
    
    async with aiofiles.open(file_path, 'wb') as f:
        await f.write(content)
    
    # Analyze ZIP structure
    structure = {"mods": False, "config": False, "fancymenu": False, "forge": False, "fabric": False}
    try:
        with zipfile.ZipFile(file_path, 'r') as zf:
            for name in zf.namelist():
                if name.startswith("mods/"):
                    structure["mods"] = True
                elif name.startswith("config/"):
                    structure["config"] = True
                elif name.startswith("fancymenu/"):
                    structure["fancymenu"] = True
                elif name.startswith("forge/") or "forge" in name.lower():
                    structure["forge"] = True
                elif name.startswith("fabric/") or "fabric" in name.lower():
                    structure["fabric"] = True
    except Exception as e:
        logger.error(f"Error analyzing ZIP: {e}")
    
    # Save modpack version record
    modpack_id = f"modpack_{uuid.uuid4().hex[:12]}"
    now = datetime.now(timezone.utc).isoformat()
    
    modpack_record = {
        "modpack_id": modpack_id,
        "category_id": category_id,
        "version": version,
        "changelog": changelog,
        "file_path": str(file_path),
        "file_hash": file_hash,
        "file_size": len(content),
        "structure": structure,
        "created_at": now
    }
    
    await db.modpacks.insert_one(modpack_record)
    
    # Update category
    await db.categories.update_one(
        {"category_id": category_id},
        {"$set": {"current_version": version, "modpack_hash": file_hash, "updated_at": now}}
    )
    
    modpack_record.pop("_id", None)
    return modpack_record

@api_router.get("/modpacks/category/{category_id}")
async def get_category_modpacks(category_id: str):
    modpacks = await db.modpacks.find(
        {"category_id": category_id}, {"_id": 0}
    ).sort("created_at", -1).to_list(50)
    return {"modpacks": modpacks}

@api_router.get("/modpacks/{modpack_id}/download")
async def download_modpack(modpack_id: str):
    modpack = await db.modpacks.find_one({"modpack_id": modpack_id}, {"_id": 0})
    if not modpack:
        raise HTTPException(status_code=404, detail="Modpack not found")
    
    file_path = Path(modpack["file_path"])
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Modpack file not found")
    
    return FileResponse(
        file_path,
        media_type="application/zip",
        filename=f"modpack_{modpack['version']}.zip"
    )

# ==================== CONFIG GENERATION ====================

@api_router.get("/config/{launcher_id}/pages_data.json")
async def get_pages_data(launcher_id: str):
    launcher = await db.launchers.find_one({"launcher_id": launcher_id}, {"_id": 0})
    if not launcher:
        raise HTTPException(status_code=404, detail="Launcher not found")
    return launcher.get("pages_data", {})

@api_router.get("/config/{launcher_id}/config.ini")
async def get_config_ini(launcher_id: str):
    launcher = await db.launchers.find_one({"launcher_id": launcher_id}, {"_id": 0})
    if not launcher:
        raise HTTPException(status_code=404, detail="Launcher not found")
    
    config = launcher.get("config_ini", {})
    
    # Generate INI format
    ini_content = ""
    for section, values in config.items():
        ini_content += f"[{section}]\n"
        for key, value in values.items():
            ini_content += f"{key}={value}\n"
        ini_content += "\n"
    
    return Response(content=ini_content, media_type="text/plain")

@api_router.get("/config/{launcher_id}/category/{category_id}")
async def get_category_config(launcher_id: str, category_id: str):
    category = await db.categories.find_one(
        {"category_id": category_id, "launcher_id": launcher_id}, {"_id": 0}
    )
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    
    return {
        "name": category["name"],
        "minecraft": category["minecraft_version"],
        "loader": category["loader"],
        "java": category["java_version"],
        "ip": category["server_ip"],
        "port": category["server_port"],
        "maintenance": category["maintenance"],
        "version": category["current_version"],
        "hash": category["modpack_hash"]
    }

# ==================== EMAIL ROUTES ====================

@api_router.post("/email/send")
async def send_email(data: EmailRequest, user: dict = Depends(require_admin)):
    if not resend.api_key:
        raise HTTPException(status_code=500, detail="Email service not configured")
    
    params = {
        "from": SENDER_EMAIL,
        "to": [data.recipient_email],
        "subject": data.subject,
        "html": data.html_content
    }
    
    try:
        email = await asyncio.to_thread(resend.Emails.send, params)
        return {"status": "success", "email_id": email.get("id")}
    except Exception as e:
        logger.error(f"Email error: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to send: {str(e)}")

@api_router.post("/email/notify-update")
async def notify_modpack_update(category_id: str, user: dict = Depends(get_current_user)):
    """Send update notification to subscribers"""
    category = await db.categories.find_one({"category_id": category_id}, {"_id": 0})
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    
    # This would send to subscribed users - simplified for now
    return {"status": "notifications queued", "category": category["name"]}

# ==================== ADMIN ROUTES ====================

@api_router.get("/admin/users")
async def admin_get_users(user: dict = Depends(require_admin)):
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(500)
    return {"users": users}

@api_router.put("/admin/users/{user_id}")
async def admin_update_user(user_id: str, data: AdminUserUpdate, admin: dict = Depends(require_admin)):
    update_data = {k: v for k, v in data.model_dump().items() if v is not None}
    if not update_data:
        raise HTTPException(status_code=400, detail="No data to update")
    
    await db.users.update_one({"user_id": user_id}, {"$set": update_data})
    updated = await db.users.find_one({"user_id": user_id}, {"_id": 0, "password_hash": 0})
    return updated

@api_router.get("/admin/launchers")
async def admin_get_all_launchers(user: dict = Depends(require_admin)):
    launchers = await db.launchers.find({}, {"_id": 0}).to_list(500)
    return {"launchers": launchers}

@api_router.get("/admin/stats")
async def admin_get_stats(user: dict = Depends(require_admin)):
    users_count = await db.users.count_documents({})
    launchers_count = await db.launchers.count_documents({})
    categories_count = await db.categories.count_documents({})
    modpacks_count = await db.modpacks.count_documents({})
    
    return {
        "users": users_count,
        "launchers": launchers_count,
        "categories": categories_count,
        "modpacks": modpacks_count
    }

@api_router.get("/admin/logs")
async def admin_get_logs(limit: int = 100, user: dict = Depends(require_admin)):
    logs = await db.activity_logs.find({}, {"_id": 0}).sort("timestamp", -1).to_list(limit)
    return {"logs": logs}

# ==================== PUBLIC ROUTES ====================

@api_router.get("/")
async def root():
    return {"message": "MineLaunch API v1.0", "status": "online"}

@api_router.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.now(timezone.utc).isoformat()}

# Include router and setup middleware
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
