import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../components/ui/dropdown-menu';
import { Badge } from '../components/ui/badge';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { 
  Rocket, 
  Plus, 
  Settings, 
  Package, 
  Edit3, 
  Trash2, 
  MoreVertical,
  LogOut,
  Shield,
  Download,
  Eye,
  Calendar
} from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function Dashboard() {
  const navigate = useNavigate();
  const { user, logout, getAuthHeaders } = useAuth();
  const [launchers, setLaunchers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [newLauncher, setNewLauncher] = useState({ name: '', description: '' });

  useEffect(() => {
    fetchLaunchers();
  }, []);

  const fetchLaunchers = async () => {
    try {
      const response = await fetch(`${API}/launchers`, {
        credentials: 'include',
        headers: getAuthHeaders()
      });
      const data = await response.json();
      setLaunchers(data.launchers || []);
    } catch (error) {
      toast.error('Error al cargar launchers');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateLauncher = async (e) => {
    e.preventDefault();
    try {
      const response = await fetch(`${API}/launchers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'include',
        body: JSON.stringify(newLauncher)
      });

      if (!response.ok) throw new Error('Error al crear launcher');

      const launcher = await response.json();
      setLaunchers([...launchers, launcher]);
      setCreateOpen(false);
      setNewLauncher({ name: '', description: '' });
      toast.success('Launcher creado exitosamente');
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleDeleteLauncher = async (launcherId) => {
    if (!window.confirm('¿Estás seguro de eliminar este launcher?')) return;

    try {
      const response = await fetch(`${API}/launchers/${launcherId}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: getAuthHeaders()
      });

      if (!response.ok) throw new Error('Error al eliminar');

      setLaunchers(launchers.filter(l => l.launcher_id !== launcherId));
      toast.success('Launcher eliminado');
    } catch (error) {
      toast.error(error.message);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Sidebar */}
      <aside className="fixed left-0 top-0 bottom-0 w-64 border-r border-border bg-card/50 backdrop-blur-xl">
        <div className="p-6">
          <Link to="/" className="flex items-center gap-2" data-testid="dashboard-logo">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <Rocket className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="font-heading font-bold text-lg">MineLaunch</span>
          </Link>
        </div>

        <nav className="px-3 space-y-1">
          <Link 
            to="/dashboard" 
            className="flex items-center gap-3 px-3 py-2 rounded-lg bg-primary/10 text-primary"
            data-testid="nav-dashboard"
          >
            <Rocket className="w-4 h-4" />
            <span className="text-sm font-medium">Mis Launchers</span>
          </Link>
          
          {user?.role === 'admin' && (
            <Link 
              to="/admin" 
              className="flex items-center gap-3 px-3 py-2 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              data-testid="nav-admin"
            >
              <Shield className="w-4 h-4" />
              <span className="text-sm font-medium">Admin Panel</span>
            </Link>
          )}
        </nav>

        <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-border">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-3 w-full p-2 rounded-lg hover:bg-muted transition-colors" data-testid="user-menu">
                <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                  <span className="text-sm font-medium text-primary">
                    {user?.name?.charAt(0).toUpperCase() || 'U'}
                  </span>
                </div>
                <div className="flex-1 text-left">
                  <p className="text-sm font-medium truncate">{user?.name}</p>
                  <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
                </div>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={handleLogout} className="text-destructive" data-testid="logout-btn">
                <LogOut className="w-4 h-4 mr-2" />
                Cerrar Sesión
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      {/* Main Content */}
      <main className="ml-64 p-8" data-testid="dashboard-main">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-3xl font-heading font-bold">Mis Launchers</h1>
              <p className="text-muted-foreground mt-1">Gestiona tus launchers de Minecraft</p>
            </div>

            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
              <DialogTrigger asChild>
                <Button data-testid="create-launcher-btn">
                  <Plus className="w-4 h-4 mr-2" />
                  Nuevo Launcher
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle className="font-heading">Crear Nuevo Launcher</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleCreateLauncher} className="space-y-4 mt-4">
                  <div className="space-y-2">
                    <Label htmlFor="launcher-name">Nombre</Label>
                    <Input
                      id="launcher-name"
                      placeholder="Mi Servidor"
                      value={newLauncher.name}
                      onChange={(e) => setNewLauncher({ ...newLauncher, name: e.target.value })}
                      required
                      data-testid="new-launcher-name"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="launcher-desc">Descripción</Label>
                    <Input
                      id="launcher-desc"
                      placeholder="Descripción del launcher"
                      value={newLauncher.description}
                      onChange={(e) => setNewLauncher({ ...newLauncher, description: e.target.value })}
                      data-testid="new-launcher-desc"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                      Cancelar
                    </Button>
                    <Button type="submit" data-testid="create-launcher-submit">
                      Crear Launcher
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          </div>

          {loading ? (
            <div className="flex items-center justify-center h-64">
              <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
          ) : launchers.length === 0 ? (
            <Card className="border-dashed" data-testid="empty-state">
              <CardContent className="flex flex-col items-center justify-center py-16">
                <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
                  <Rocket className="w-8 h-8 text-muted-foreground" />
                </div>
                <h3 className="font-heading font-semibold text-lg mb-2">No tienes launchers</h3>
                <p className="text-muted-foreground text-center mb-4">
                  Crea tu primer launcher para empezar
                </p>
                <Button onClick={() => setCreateOpen(true)}>
                  <Plus className="w-4 h-4 mr-2" />
                  Crear Launcher
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {launchers.map((launcher) => (
                <Card 
                  key={launcher.launcher_id} 
                  className="group hover:border-primary/50 transition-colors"
                  data-testid={`launcher-card-${launcher.launcher_id}`}
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                          <Rocket className="w-5 h-5 text-primary" />
                        </div>
                        <div>
                          <CardTitle className="font-heading text-lg">{launcher.name}</CardTitle>
                          <CardDescription className="text-xs">
                            <Calendar className="w-3 h-3 inline mr-1" />
                            {new Date(launcher.created_at).toLocaleDateString()}
                          </CardDescription>
                        </div>
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="opacity-0 group-hover:opacity-100 transition-opacity">
                            <MoreVertical className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => handleDeleteLauncher(launcher.launcher_id)} className="text-destructive">
                            <Trash2 className="w-4 h-4 mr-2" />
                            Eliminar
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground mb-4 line-clamp-2">
                      {launcher.description || 'Sin descripción'}
                    </p>
                    
                    <div className="flex items-center gap-2 mb-4">
                      {launcher.is_public ? (
                        <Badge variant="secondary" className="text-xs">
                          <Eye className="w-3 h-3 mr-1" />
                          Público
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-xs">Privado</Badge>
                      )}
                      {launcher.maintenance && (
                        <Badge variant="destructive" className="text-xs">Mantenimiento</Badge>
                      )}
                      <Badge variant="outline" className="text-xs">
                        <Download className="w-3 h-3 mr-1" />
                        {launcher.download_count}
                      </Badge>
                    </div>

                    <div className="flex gap-2">
                      <Link to={`/builder/${launcher.launcher_id}`} className="flex-1">
                        <Button variant="outline" className="w-full" size="sm" data-testid={`edit-launcher-${launcher.launcher_id}`}>
                          <Edit3 className="w-4 h-4 mr-2" />
                          Builder
                        </Button>
                      </Link>
                      <Link to={`/modpacks/${launcher.launcher_id}`} className="flex-1">
                        <Button variant="outline" className="w-full" size="sm" data-testid={`modpacks-${launcher.launcher_id}`}>
                          <Package className="w-4 h-4 mr-2" />
                          Modpacks
                        </Button>
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
