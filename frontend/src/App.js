// Router root. Routes: "/" → Login, "/chat" → Chat, "/dashboard" → Dashboard, "/client-dashboard" → ClientDashboard.
import Login from "./pages/Login";
import Chat from "./pages/Chat";
import Dashboard from "./pages/Dashboard";
import ClientDashboard from "./pages/ClientDashboard";
import NatiqDashboard from "./pages/NatiqDashboard";

import { BrowserRouter, Routes, Route } from "react-router-dom";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/chat" element={<Chat />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/client-dashboard" element={<ClientDashboard />} />
        <Route path="/natiq-dashboard" element={<NatiqDashboard />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
