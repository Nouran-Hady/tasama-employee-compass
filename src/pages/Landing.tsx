import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle, FileText, Users, Shield, Zap, Eye, Database } from "lucide-react";
import { Link } from "react-router-dom";
import heroImage from "@/assets/hero-image.jpg";
import { LinkedInScraper } from "@/components/LinkedInScraper";
import { useAuth } from "@/hooks/useAuth";

const Landing = () => {
  const { userRole } = useAuth();
  const isHROrAdmin = userRole === 'admin' || userRole === 'hr_manager';
  const features = [
    {
      icon: FileText,
      title: "AI-Powered Document Processing",
      description: "Extract data from CVs, National IDs, and documents with Azure AI and OpenAI enrichment"
    },
    {
      icon: Users,
      title: "LinkedIn Integration",
      description: "Seamlessly import professional profiles via official LinkedIn OAuth API"
    },
    {
      icon: Shield,
      title: "Compliance & Security",
      description: "GDPR-compliant with audit trails, consent management, and data retention controls"
    },
    {
      icon: Zap,
      title: "Smart Chatbot Assistant",
      description: "Intelligent conversation flows to collect missing information and verify details"
    },
    {
      icon: Eye,
      title: "360° Employee Profiles",
      description: "Comprehensive view of employee data with verification status and evidence tracking"
    },
    {
      icon: Database,
      title: "Enterprise Integration",
      description: "API-first design with webhooks, exports, and role-based access controls"
    }
  ];

  const steps = [
    { number: "01", title: "Upload Documents", description: "CV, National ID, and LinkedIn profile" },
    { number: "02", title: "AI Processing", description: "Automated extraction and enrichment" },
    { number: "03", title: "Review & Verify", description: "Employee reviews and confirms data" },
    { number: "04", title: "Complete Profile", description: "Consent and finalize 360° profile" }
  ];

  return (
    <div className="min-h-screen bg-background">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-hero">
        <div className="absolute inset-0 bg-black/20" />
        <div 
          className="absolute inset-0 bg-cover bg-center opacity-30"
          style={{ backgroundImage: `url(${heroImage})` }}
        />
        <div className="relative container mx-auto px-4 py-24 sm:py-32">
          <div className="max-w-4xl mx-auto text-center text-white">
            <Badge variant="secondary" className="mb-6 bg-white/10 text-white border-white/20">
              🚀 Next-Generation Employee Onboarding
            </Badge>
            <h1 className="text-4xl sm:text-6xl font-bold mb-6">
              Automated Employee 
              <br />
              <span className="bg-gradient-to-r from-white to-blue-200 bg-clip-text text-transparent">
                Verification & Onboarding
              </span>
            </h1>
            <p className="text-xl sm:text-2xl mb-8 text-white/90 max-w-3xl mx-auto">
              Transform your HR processes with AI-powered document processing, LinkedIn integration, 
              and intelligent data enrichment for comprehensive employee profiles.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Button 
                size="lg" 
                className="bg-white text-primary hover:bg-white/90 shadow-elegant text-lg px-8 py-3"
                asChild
              >
                <Link to="/employee/intake">Start Employee Onboarding</Link>
              </Button>
              {isHROrAdmin && (
                <Button 
                  size="lg" 
                  variant="outline" 
                  className="text-primary border-white/30 hover:bg-white/10 text-lg px-8 py-3"
                  asChild
                >
                  <Link to="/admin">HR Admin Dashboard</Link>
                </Button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20 bg-secondary/30">
        <div className="container mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              Everything You Need for Modern HR
            </h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
              Streamline employee onboarding with enterprise-grade AI, security, and compliance features
            </p>
          </div>
          
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {features.map((feature, index) => (
              <Card key={index} className="bg-gradient-card shadow-card border-0 hover:shadow-elegant transition-all duration-300">
                <CardHeader>
                  <div className="h-12 w-12 rounded-lg bg-gradient-primary flex items-center justify-center mb-4">
                    <feature.icon className="h-6 w-6 text-white" />
                  </div>
                  <CardTitle className="text-xl">{feature.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-base">
                    {feature.description}
                  </CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Process Steps */}
      <section className="py-20">
        <div className="container mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              Simple 4-Step Process
            </h2>
            <p className="text-lg text-muted-foreground">
              From document upload to complete employee profile in minutes
            </p>
          </div>
          
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
            {steps.map((step, index) => (
              <div key={index} className="text-center">
                <div className="h-16 w-16 rounded-full bg-gradient-primary text-white flex items-center justify-center text-2xl font-bold mx-auto mb-4 shadow-soft">
                  {step.number}
                </div>
                <h3 className="text-xl font-semibold mb-2">{step.title}</h3>
                <p className="text-muted-foreground">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Compliance Section */}
      <section className="py-20 bg-secondary/30">
        <div className="container mx-auto px-4">
          <div className="max-w-4xl mx-auto text-center">
            <h2 className="text-3xl sm:text-4xl font-bold mb-8">
              Enterprise-Grade Security & Compliance
            </h2>
            <div className="grid md:grid-cols-3 gap-8 mb-12">
              <div className="flex flex-col items-center">
                <Shield className="h-12 w-12 text-primary mb-4" />
                <h3 className="font-semibold mb-2">GDPR Compliant</h3>
                <p className="text-sm text-muted-foreground">Full data protection and privacy compliance</p>
              </div>
              <div className="flex flex-col items-center">
                <FileText className="h-12 w-12 text-primary mb-4" />
                <h3 className="font-semibold mb-2">Audit Trails</h3>
                <p className="text-sm text-muted-foreground">Complete tracking of all data changes</p>
              </div>
              <div className="flex flex-col items-center">
                <CheckCircle className="h-12 w-12 text-primary mb-4" />
                <h3 className="font-semibold mb-2">Consent Management</h3>
                <p className="text-sm text-muted-foreground">Explicit consent with withdrawal rights</p>
              </div>
            </div>
            
            <div className="bg-card rounded-lg p-8 shadow-card">
              <h3 className="text-lg font-semibold mb-4">Data Retention & Privacy</h3>
              <div className="flex flex-wrap justify-center gap-4 text-sm text-muted-foreground">
                <span>• 7-year data retention policy</span>
                <span>• Right to data portability</span>
                <span>• Secure data deletion</span>
                <span>• End-to-end encryption</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* LinkedIn Scraper Demo Section */}
      <section className="py-20">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              Try LinkedIn Profile Scraping
            </h2>
            <p className="text-lg text-muted-foreground">
              Test our LinkedIn scraping integration with ScrapingDog API and OpenAI processing
            </p>
          </div>
          <LinkedInScraper />
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-hero text-white">
        <div className="container mx-auto px-4 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold mb-6">
            Ready to Transform Your HR Process?
          </h2>
          <p className="text-xl mb-8 max-w-2xl mx-auto text-white/90">
            Join forward-thinking companies using AI-powered employee onboarding
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button 
              size="lg" 
              className="bg-white text-primary hover:bg-white/90 shadow-elegant px-8 py-3"
              asChild
            >
              <Link to="/employee/intake">Start Free Trial</Link>
            </Button>
            <Button 
              size="lg" 
              variant="outline" 
              className="text-primary border-white/30 hover:bg-white/10 px-8 py-3"
            >
              Schedule Demo
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Landing;