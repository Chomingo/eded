import { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { DndProvider, useDrag, useDrop } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { ScrollArea } from '../components/ui/scroll-area';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { 
  ArrowLeft, Save, Plus, Trash2, Home, Settings, Package, 
  Play, Download, Link2, Copy, AlertTriangle, FolderOpen,
  Image, Type, MousePointer, Palette, Move
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

// Available actions for buttons
const ACTIONS = [
  { id: 'download_category', label: 'Descargar Modpack', icon: Download, params: ['categoria'] },
  { id: 'update_category', label: 'Actualizar Modpack', icon: Download, params: ['categoria'] },
  { id: 'launch_category', label: 'Lanzar Minecraft', icon: Play, params: ['categoria'] },
  { id: 'open_category_folder', label: 'Abrir Carpeta', icon: FolderOpen, params: ['categoria'] },
  { id: 'open_url', label: 'Abrir URL', icon: Link2, params: ['url'] },
  { id: 'copy_server_ip', label: 'Copiar IP', icon: Copy, params: ['categoria'] },
  { id: 'show_popup', label: 'Mostrar Popup', icon: AlertTriangle, params: ['titulo', 'tipo'] },
  { id: 'verify_category', label: 'Verificar Archivos', icon: Settings, params: ['categoria', 'page'] },
];

// Element types
const ELEMENT_TYPES = [
  { id: 'button', label: 'Botón', icon: MousePointer },
  { id: 'label', label: 'Texto', icon: Type },
  { id: 'image', label: 'Imagen', icon: Image },
];

// Draggable Element in Toolbox
function ToolboxItem({ type, icon: Icon, label }) {
  const [{ isDragging }, drag] = useDrag(() => ({
    type: 'NEW_ELEMENT',
    item: { elementType: type },
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
  }));

  return (
    <div
      ref={drag}
      className={`flex items-center gap-2 p-3 rounded-lg border border-border bg-card hover:border-primary/50 cursor-move transition-colors ${isDragging ? 'opacity-50' : ''}`}
      data-testid={`toolbox-${type}`}
    >
      <Icon className="w-4 h-4 text-muted-foreground" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

// Draggable Element on Canvas
function CanvasElement({ element, isSelected, onSelect, onUpdate, onDelete }) {
  const [{ isDragging }, drag] = useDrag(() => ({
    type: 'CANVAS_ELEMENT',
    item: { id: element.id },
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
  }));

  const baseStyle = {
    left: element.x || 0,
    top: element.y || 0,
    width: element.width || 120,
    height: element.height || 40,
  };

  const renderElement = () => {
    switch (element.type) {
      case 'button':
        return (
          <button
            className="w-full h-full rounded-md text-sm font-medium transition-colors"
            style={{
              backgroundColor: element.bgColor || '#6366f1',
              color: element.textColor || '#ffffff',
            }}
          >
            {element.text || 'Botón'}
          </button>
        );
      case 'label':
        return (
          <span
            className="block w-full h-full flex items-center"
            style={{
              color: element.textColor || '#ffffff',
              fontSize: element.fontSize || 14,
            }}
          >
            {element.text || 'Texto'}
          </span>
        );
      case 'image':
        return (
          <img
            src={element.src || 'https://via.placeholder.com/120x40'}
            alt={element.alt || 'Imagen'}
            className="w-full h-full object-cover rounded"
          />
        );
      default:
        return null;
    }
  };

  return (
    <div
      ref={drag}
      className={`absolute cursor-move ${isSelected ? 'ring-2 ring-primary' : ''} ${isDragging ? 'opacity-50' : ''}`}
      style={baseStyle}
      onClick={(e) => { e.stopPropagation(); onSelect(element.id); }}
      data-testid={`canvas-element-${element.id}`}
    >
      {renderElement()}
      {isSelected && (
        <button
          className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center text-xs"
          onClick={(e) => { e.stopPropagation(); onDelete(element.id); }}
        >
          ×
        </button>
      )}
    </div>
  );
}

// Canvas Drop Area
function Canvas({ elements, selectedId, onSelect, onUpdate, onDelete, onDrop }) {
  const [, drop] = useDrop(() => ({
    accept: ['NEW_ELEMENT', 'CANVAS_ELEMENT'],
    drop: (item, monitor) => {
      const offset = monitor.getClientOffset();
      const canvasRect = document.getElementById('builder-canvas')?.getBoundingClientRect();
      if (offset && canvasRect) {
        const x = offset.x - canvasRect.left;
        const y = offset.y - canvasRect.top;
        onDrop(item, x, y);
      }
    },
  }));

  return (
    <div
      id="builder-canvas"
      ref={drop}
      className="flex-1 bg-[#0a0a0c] relative overflow-hidden min-h-[500px]"
      onClick={() => onSelect(null)}
      data-testid="builder-canvas"
    >
      {/* Grid pattern */}
      <div 
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage: 'radial-gradient(circle, #333 1px, transparent 1px)',
          backgroundSize: '20px 20px'
        }}
      />
      
      {elements.map((el) => (
        <CanvasElement
          key={el.id}
          element={el}
          isSelected={selectedId === el.id}
          onSelect={onSelect}
          onUpdate={onUpdate}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}

export default function LauncherBuilder() {
  const { launcherId } = useParams();
  const navigate = useNavigate();
  const { getAuthHeaders } = useAuth();
  
  const [launcher, setLauncher] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [categories, setCategories] = useState([]);
  
  // Builder state
  const [pages, setPages] = useState([]);
  const [currentPageId, setCurrentPageId] = useState('home');
  const [selectedElementId, setSelectedElementId] = useState(null);
  const [addPageOpen, setAddPageOpen] = useState(false);
  const [newPageName, setNewPageName] = useState('');

  useEffect(() => {
    fetchLauncher();
    fetchCategories();
  }, [launcherId]);

  const fetchLauncher = async () => {
    try {
      const response = await fetch(`${API}/launchers/${launcherId}`, {
        credentials: 'include',
        headers: getAuthHeaders()
      });
      if (!response.ok) throw new Error('Launcher no encontrado');
      
      const data = await response.json();
      setLauncher(data);
      
      // Load pages from launcher data
      if (data.pages_data?.pages) {
        setPages(data.pages_data.pages);
        if (data.pages_data.pages.length > 0) {
          setCurrentPageId(data.pages_data.pages[0].page_id);
        }
      }
    } catch (error) {
      toast.error(error.message);
      navigate('/dashboard');
    } finally {
      setLoading(false);
    }
  };

  const fetchCategories = async () => {
    try {
      const response = await fetch(`${API}/categories/launcher/${launcherId}`, {
        credentials: 'include',
        headers: getAuthHeaders()
      });
      const data = await response.json();
      setCategories(data.categories || []);
    } catch (error) {
      console.error('Error fetching categories:', error);
    }
  };

  const currentPage = pages.find(p => p.page_id === currentPageId) || pages[0];

  const handleSave = async () => {
    setSaving(true);
    try {
      const pagesData = {
        pages: pages,
        sidebar: launcher?.pages_data?.sidebar || { logo_url: '', width: 200 },
        theme: launcher?.pages_data?.theme || {
          primary_color: '#6366f1',
          background_color: '#09090b',
          text_color: '#fafafa'
        }
      };

      const response = await fetch(`${API}/launchers/${launcherId}/pages`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        credentials: 'include',
        body: JSON.stringify(pagesData)
      });

      if (!response.ok) throw new Error('Error al guardar');
      
      toast.success('Cambios guardados');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddPage = () => {
    if (!newPageName.trim()) return;
    
    const newPage = {
      page_id: uuidv4(),
      name: newPageName,
      icon: 'Home',
      background_url: '',
      elements: []
    };
    
    setPages([...pages, newPage]);
    setCurrentPageId(newPage.page_id);
    setAddPageOpen(false);
    setNewPageName('');
  };

  const handleDeletePage = (pageId) => {
    if (pages.length <= 1) {
      toast.error('Debe haber al menos una página');
      return;
    }
    
    const newPages = pages.filter(p => p.page_id !== pageId);
    setPages(newPages);
    
    if (currentPageId === pageId) {
      setCurrentPageId(newPages[0].page_id);
    }
  };

  const handleDrop = useCallback((item, x, y) => {
    if (item.elementType) {
      // New element from toolbox
      const newElement = {
        id: uuidv4(),
        type: item.elementType,
        x: Math.max(0, x - 60),
        y: Math.max(0, y - 20),
        width: item.elementType === 'image' ? 200 : 120,
        height: item.elementType === 'image' ? 100 : 40,
        text: item.elementType === 'button' ? 'Botón' : item.elementType === 'label' ? 'Texto' : '',
        bgColor: '#6366f1',
        textColor: '#ffffff',
        action: null,
        actionParams: {}
      };

      setPages(pages.map(p => {
        if (p.page_id === currentPageId) {
          return { ...p, elements: [...p.elements, newElement] };
        }
        return p;
      }));
      
      setSelectedElementId(newElement.id);
    } else if (item.id) {
      // Move existing element
      setPages(pages.map(p => {
        if (p.page_id === currentPageId) {
          return {
            ...p,
            elements: p.elements.map(el => {
              if (el.id === item.id) {
                return { ...el, x: Math.max(0, x - 60), y: Math.max(0, y - 20) };
              }
              return el;
            })
          };
        }
        return p;
      }));
    }
  }, [pages, currentPageId]);

  const handleUpdateElement = (elementId, updates) => {
    setPages(pages.map(p => {
      if (p.page_id === currentPageId) {
        return {
          ...p,
          elements: p.elements.map(el => {
            if (el.id === elementId) {
              return { ...el, ...updates };
            }
            return el;
          })
        };
      }
      return p;
    }));
  };

  const handleDeleteElement = (elementId) => {
    setPages(pages.map(p => {
      if (p.page_id === currentPageId) {
        return {
          ...p,
          elements: p.elements.filter(el => el.id !== elementId)
        };
      }
      return p;
    }));
    setSelectedElementId(null);
  };

  const selectedElement = currentPage?.elements?.find(el => el.id === selectedElementId);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <DndProvider backend={HTML5Backend}>
      <div className="min-h-screen bg-background flex flex-col">
        {/* Header */}
        <header className="h-14 border-b border-border bg-card/50 backdrop-blur flex items-center justify-between px-4">
          <div className="flex items-center gap-4">
            <Link to="/dashboard" className="text-muted-foreground hover:text-foreground transition-colors">
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <h1 className="font-heading font-semibold">{launcher?.name} - Builder</h1>
          </div>
          
          <Button onClick={handleSave} disabled={saving} data-testid="save-builder">
            <Save className="w-4 h-4 mr-2" />
            {saving ? 'Guardando...' : 'Guardar'}
          </Button>
        </header>

        <div className="flex-1 flex">
          {/* Left Sidebar - Pages */}
          <aside className="w-56 border-r border-border bg-card/30 flex flex-col">
            <div className="p-3 border-b border-border flex items-center justify-between">
              <span className="text-sm font-medium">Páginas</span>
              <Dialog open={addPageOpen} onOpenChange={setAddPageOpen}>
                <DialogTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-7 w-7" data-testid="add-page-btn">
                    <Plus className="w-4 h-4" />
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Nueva Página</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4 mt-4">
                    <div className="space-y-2">
                      <Label>Nombre de la página</Label>
                      <Input
                        value={newPageName}
                        onChange={(e) => setNewPageName(e.target.value)}
                        placeholder="Ej: Mods, Settings..."
                        data-testid="new-page-name"
                      />
                    </div>
                    <Button onClick={handleAddPage} className="w-full" data-testid="create-page-btn">
                      Crear Página
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
            
            <ScrollArea className="flex-1">
              <div className="p-2 space-y-1">
                {pages.map((page) => (
                  <div
                    key={page.page_id}
                    className={`flex items-center justify-between p-2 rounded-md cursor-pointer transition-colors ${
                      currentPageId === page.page_id 
                        ? 'bg-primary/10 text-primary' 
                        : 'hover:bg-muted'
                    }`}
                    onClick={() => setCurrentPageId(page.page_id)}
                    data-testid={`page-${page.page_id}`}
                  >
                    <div className="flex items-center gap-2">
                      <Home className="w-4 h-4" />
                      <span className="text-sm">{page.name}</span>
                    </div>
                    {pages.length > 1 && (
                      <button
                        className="opacity-0 group-hover:opacity-100 hover:text-destructive"
                        onClick={(e) => { e.stopPropagation(); handleDeletePage(page.page_id); }}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </ScrollArea>
          </aside>

          {/* Canvas */}
          <Canvas
            elements={currentPage?.elements || []}
            selectedId={selectedElementId}
            onSelect={setSelectedElementId}
            onUpdate={handleUpdateElement}
            onDelete={handleDeleteElement}
            onDrop={handleDrop}
          />

          {/* Right Sidebar - Properties & Toolbox */}
          <aside className="w-72 border-l border-border bg-card/30 flex flex-col">
            <Tabs defaultValue="toolbox" className="flex-1 flex flex-col">
              <TabsList className="mx-3 mt-3">
                <TabsTrigger value="toolbox" className="flex-1">Elementos</TabsTrigger>
                <TabsTrigger value="properties" className="flex-1">Propiedades</TabsTrigger>
              </TabsList>

              <TabsContent value="toolbox" className="flex-1 p-3 space-y-2">
                {ELEMENT_TYPES.map((type) => (
                  <ToolboxItem key={type.id} type={type.id} icon={type.icon} label={type.label} />
                ))}
              </TabsContent>

              <TabsContent value="properties" className="flex-1 p-3 overflow-auto">
                {selectedElement ? (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label>Texto</Label>
                      <Input
                        value={selectedElement.text || ''}
                        onChange={(e) => handleUpdateElement(selectedElement.id, { text: e.target.value })}
                        data-testid="element-text"
                      />
                    </div>

                    {selectedElement.type === 'button' && (
                      <>
                        <div className="space-y-2">
                          <Label>Color de Fondo</Label>
                          <Input
                            type="color"
                            value={selectedElement.bgColor || '#6366f1'}
                            onChange={(e) => handleUpdateElement(selectedElement.id, { bgColor: e.target.value })}
                            data-testid="element-bgcolor"
                          />
                        </div>

                        <div className="space-y-2">
                          <Label>Acción</Label>
                          <Select
                            value={selectedElement.action || ''}
                            onValueChange={(value) => handleUpdateElement(selectedElement.id, { action: value })}
                          >
                            <SelectTrigger data-testid="element-action">
                              <SelectValue placeholder="Seleccionar acción" />
                            </SelectTrigger>
                            <SelectContent>
                              {ACTIONS.map((action) => (
                                <SelectItem key={action.id} value={action.id}>
                                  {action.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        {selectedElement.action && (
                          <div className="space-y-2">
                            <Label>Categoría</Label>
                            <Select
                              value={selectedElement.actionParams?.categoria || ''}
                              onValueChange={(value) => handleUpdateElement(selectedElement.id, { 
                                actionParams: { ...selectedElement.actionParams, categoria: value }
                              })}
                            >
                              <SelectTrigger data-testid="element-category">
                                <SelectValue placeholder="Seleccionar categoría" />
                              </SelectTrigger>
                              <SelectContent>
                                {categories.map((cat) => (
                                  <SelectItem key={cat.category_id} value={cat.category_id}>
                                    {cat.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                      </>
                    )}

                    {selectedElement.type === 'image' && (
                      <div className="space-y-2">
                        <Label>URL de Imagen</Label>
                        <Input
                          value={selectedElement.src || ''}
                          onChange={(e) => handleUpdateElement(selectedElement.id, { src: e.target.value })}
                          placeholder="https://..."
                          data-testid="element-src"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-2">
                        <Label>Ancho</Label>
                        <Input
                          type="number"
                          value={selectedElement.width || 120}
                          onChange={(e) => handleUpdateElement(selectedElement.id, { width: parseInt(e.target.value) })}
                          data-testid="element-width"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Alto</Label>
                        <Input
                          type="number"
                          value={selectedElement.height || 40}
                          onChange={(e) => handleUpdateElement(selectedElement.id, { height: parseInt(e.target.value) })}
                          data-testid="element-height"
                        />
                      </div>
                    </div>

                    <Button
                      variant="destructive"
                      className="w-full"
                      onClick={() => handleDeleteElement(selectedElement.id)}
                      data-testid="delete-element"
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Eliminar Elemento
                    </Button>
                  </div>
                ) : (
                  <div className="text-center text-muted-foreground py-8">
                    <Move className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    <p className="text-sm">Selecciona un elemento para editar sus propiedades</p>
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </aside>
        </div>
      </div>
    </DndProvider>
  );
}
