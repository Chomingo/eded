import { Link } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { 
  Rocket, 
  Layers, 
  Settings, 
  Download, 
  Shield, 
  Zap,
  ChevronRight,
  Github,
  Twitter
} from 'lucide-react';

export default function LandingPage() {
  const features = [
    {
      icon: <Layers className="w-6 h-6" />,
      title: "Builder No-Code",
      description: "Crea launchers personalizados arrastrando y soltando. Sin programación."
    },
    {
      icon: <Settings className="w-6 h-6" />,
      title: "100% Configurable",
      description: "Todo se controla mediante JSON e INI. Personaliza cada detalle."
    },
    {
      icon: <Download className="w-6 h-6" />,
      title: "Gestión de Modpacks",
      description: "Sube, versiona y distribuye tus modpacks automáticamente."
    },
    {
      icon: <Shield className="w-6 h-6" />,
      title: "Seguro",
      description: "Verificación SHA256, HTTPS y protección contra antivirus."
    },
    {
      icon: <Zap className="w-6 h-6" />,
      title: "Multi-Loader",
      description: "Soporte para Vanilla, Forge, Fabric y FancyMenu."
    },
    {
      icon: <Rocket className="w-6 h-6" />,
      title: "Auto-Actualización",
      description: "Tus jugadores siempre tendrán la última versión automáticamente."
    }
  ];

  return (
    <div className="min-h-screen bg-background">
      {/* Navbar */}
      <nav className="fixed top-0 left-0 right-0 z-50 h-16 border-b border-border bg-background/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-full flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2" data-testid="logo-link">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <Rocket className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="font-heading font-bold text-xl">MineLaunch</span>
          </Link>
          
          <div className="flex items-center gap-4">
            <Link to="/download">
              <Button variant="ghost" data-testid="nav-download">Descargar</Button>
            </Link>
            <Link to="/login">
              <Button variant="ghost" data-testid="nav-login">Iniciar Sesión</Button>
            </Link>
            <Link to="/register">
              <Button data-testid="nav-register">Comenzar Gratis</Button>
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="pt-32 pb-20 px-6 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/10 via-purple-500/5 to-transparent" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-primary/5 rounded-full blur-3xl" />
        
        <div className="max-w-7xl mx-auto relative">
          <div className="max-w-3xl">
            <h1 className="text-5xl md:text-7xl font-bold tracking-tight leading-none font-heading mb-6 animate-fade-in">
              Crea tu{' '}
              <span className="text-gradient">Launcher</span>
              <br />de Minecraft
            </h1>
            <p className="text-lg md:text-xl text-muted-foreground mb-8 animate-fade-in animation-delay-100">
              Plataforma profesional para crear launchers personalizados sin programar. 
              Gestiona modpacks, configura servidores y distribuye a tu comunidad.
            </p>
            <div className="flex flex-wrap gap-4 animate-fade-in animation-delay-200">
              <Link to="/register">
                <Button size="lg" className="glow-primary" data-testid="hero-cta">
                  Crear Mi Launcher
                  <ChevronRight className="w-4 h-4 ml-2" />
                </Button>
              </Link>
              <Link to="/download">
                <Button size="lg" variant="outline" data-testid="hero-download">
                  Ver Launchers
                </Button>
              </Link>
            </div>
          </div>

          {/* Hero Image */}
          <div className="mt-16 animate-fade-in animation-delay-300">
            <div className="relative rounded-xl overflow-hidden border border-white/10 glass">
              <img 
                src="https://images.unsplash.com/photo-1663726038532-09643f658e80?crop=entropy&cs=srgb&fm=jpg&q=85&w=1200"
                alt="Gaming Setup"
                className="w-full h-[400px] object-cover opacity-80"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-transparent" />
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 px-6" data-testid="features-section">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-5xl font-bold tracking-tight font-heading mb-4">
              Todo lo que necesitas
            </h2>
            <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
              Un ecosistema completo para crear y administrar launchers de Minecraft profesionales
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((feature, index) => (
              <Card 
                key={index}
                className="p-6 bg-card border-white/5 hover:border-white/10 transition-all duration-200 hover:-translate-y-1"
                data-testid={`feature-card-${index}`}
              >
                <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center text-primary mb-4">
                  {feature.icon}
                </div>
                <h3 className="font-heading font-semibold text-lg mb-2">{feature.title}</h3>
                <p className="text-muted-foreground text-sm">{feature.description}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* How it Works */}
      <section className="py-20 px-6 bg-card/30" data-testid="how-it-works">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-5xl font-bold tracking-tight font-heading mb-4">
              Cómo Funciona
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              { step: "01", title: "Crea tu Launcher", desc: "Usa el builder visual para diseñar la interfaz de tu launcher" },
              { step: "02", title: "Sube tus Modpacks", desc: "Carga tus ZIPs con mods, configs y recursos" },
              { step: "03", title: "Distribuye", desc: "Comparte el enlace de descarga con tu comunidad" }
            ].map((item, i) => (
              <div key={i} className="text-center">
                <div className="w-16 h-16 rounded-full bg-primary/20 flex items-center justify-center mx-auto mb-4">
                  <span className="font-mono text-2xl font-bold text-primary">{item.step}</span>
                </div>
                <h3 className="font-heading font-semibold text-xl mb-2">{item.title}</h3>
                <p className="text-muted-foreground">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-3xl md:text-5xl font-bold tracking-tight font-heading mb-6">
            ¿Listo para crear tu launcher?
          </h2>
          <p className="text-muted-foreground text-lg mb-8">
            Únete a cientos de servidores que ya usan MineLaunch
          </p>
          <Link to="/register">
            <Button size="lg" className="glow-primary" data-testid="cta-register">
              Comenzar Ahora
              <ChevronRight className="w-4 h-4 ml-2" />
            </Button>
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border py-12 px-6">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <Rocket className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="font-heading font-bold">MineLaunch</span>
          </div>
          
          <p className="text-muted-foreground text-sm">
            © 2024 MineLaunch. Todos los derechos reservados.
          </p>
          
          <div className="flex items-center gap-4">
            <a href="https://github.com" target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground transition-colors">
              <Github className="w-5 h-5" />
            </a>
            <a href="https://twitter.com" target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground transition-colors">
              <Twitter className="w-5 h-5" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
