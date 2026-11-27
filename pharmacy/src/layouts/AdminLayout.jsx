import { useState } from "react";
import Header from "../components/Header";
import Sidebar from "../components/Sidebar";
import ToastViewport from "../components/ToastViewport";

function AdminLayout({ children, activePage, onNavigate }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50">
      <Sidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        activePage={activePage}
        onNavigate={onNavigate}
      />
      <div className="pt-16 lg:pl-64">
        <Header onMenuClick={() => setIsSidebarOpen(true)} />
        <main className="p-4 sm:p-6">{children}</main>
      </div>
      <ToastViewport />
    </div>
  );
}

export default AdminLayout;
