import { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/store/auth";
import { 
  Sidebar, 
  SidebarContent, 
  SidebarFooter, 
  SidebarGroup, 
  SidebarGroupContent, 
  SidebarHeader, 
  SidebarMenu, 
  SidebarMenuItem, 
  SidebarMenuButton,
  SidebarProvider
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { LayoutDashboard, Users, Building2, Map, Settings, FileText, LogOut, UserPlus, BarChart3, ClipboardList } from "lucide-react";

export default function AppShell({ children }: { children: ReactNode }) {
  const { admin, logout } = useAuth();
  const [location] = useLocation();

  const navItems = [
    { title: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { title: "Analytics", href: "/analytics", icon: BarChart3 },
    { title: "Employees", href: "/employees", icon: Users },
    { title: "Branches", href: "/branches", icon: Building2 },
    { title: "Assignments", href: "/assignments", icon: ClipboardList },
    { title: "Admins", href: "/admins/new", icon: UserPlus },
    { title: "Configurations", href: "/config", icon: Settings },
    { title: "Settings", href: "/settings", icon: FileText },
  ];

  return (
    <SidebarProvider>
      <div className="flex min-h-[100dvh] w-full bg-background">
        <Sidebar className="border-r border-sidebar-border bg-sidebar">
          <SidebarHeader className="h-16 flex items-center px-4 border-b border-sidebar-border">
            <div className="flex items-center gap-2 font-bold text-lg text-sidebar-primary">
              <Map className="w-6 h-6" />
              <span>Web Admin</span>
            </div>
          </SidebarHeader>
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupContent>
                <SidebarMenu>
                  {navItems.map((item) => (
                    <SidebarMenuItem key={item.title}>
                      <SidebarMenuButton 
                        asChild 
                        isActive={location === item.href || (item.href !== "/" && location.startsWith(item.href))}
                      >
                        <Link href={item.href} className="flex items-center gap-3">
                          <item.icon className="w-4 h-4" />
                          <span>{item.title}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
          <SidebarFooter className="p-4 border-t border-sidebar-border">
            <div className="flex flex-col gap-4">
              <div className="text-sm text-sidebar-foreground/80 font-medium px-2">
                {admin?.full_name}
              </div>
              <Button variant="outline" className="w-full justify-start text-sidebar-foreground bg-sidebar-accent border-sidebar-border hover:bg-sidebar-accent/80 hover:text-sidebar-foreground" onClick={logout} data-testid="button-logout">
                <LogOut className="w-4 h-4 mr-2" />
                Sign Out
              </Button>
            </div>
          </SidebarFooter>
        </Sidebar>
        
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <header className="h-16 flex items-center px-6 border-b bg-card">
            <h1 className="font-semibold text-lg text-foreground">Operations Console</h1>
          </header>
          <div className="flex-1 overflow-auto p-6">
            <div className="max-w-7xl mx-auto w-full">
              {children}
            </div>
          </div>
        </main>
      </div>
    </SidebarProvider>
  );
}
