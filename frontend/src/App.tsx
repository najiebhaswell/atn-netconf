import React from "react";
import { ActionDrawer } from "./components/ActionDrawer";
import { PendingBanner } from "./components/PendingBanner";
import { Sidebar } from "./components/Sidebar";
import { Toasts } from "./components/Toasts";
import { Topbar } from "./components/Topbar";
import { ConsoleProvider, useConsole } from "./context/ConsoleContext";
import { ArpTab } from "./pages/ArpTab";
import { AuditTab } from "./pages/AuditTab";
import { BgpTab } from "./pages/BgpTab";
import { DiagTab } from "./pages/DiagTab";
import { GwCheckTab } from "./pages/GwCheckTab";
import { HomeTab } from "./pages/HomeTab";
import { InterfaceTab } from "./pages/InterfaceTab";
import { NatTab } from "./pages/NatTab";
import { ResourceTab } from "./pages/ResourceTab";
import { RouteTab } from "./pages/RouteTab";
import { RtPolicyTab } from "./pages/RtPolicyTab";

const ConsoleShell: React.FC = () => {
  const { collapsed, errorText, tab } = useConsole();

  return (
    <>
      <div className={`app ${collapsed ? "collapsed" : ""}`}>
        <Sidebar />
        <div className="maincol">
          <Topbar />
          <div className="content">
            {errorText ? <div className="err">{errorText}</div> : null}
            <PendingBanner />

            {tab === "home" ? <HomeTab /> : null}
            {tab === "resource" ? <ResourceTab /> : null}
            {tab === "if" ? <InterfaceTab /> : null}
            {tab === "bgp" ? <BgpTab /> : null}
            {tab === "rtpolicy" ? <RtPolicyTab /> : null}
            {tab === "route" ? <RouteTab /> : null}
            {tab === "arp" ? <ArpTab /> : null}
            {tab === "gw" ? <GwCheckTab /> : null}
            {tab === "nat" ? <NatTab /> : null}
            {tab === "diag" ? <DiagTab /> : null}
            {tab === "audit" ? <AuditTab /> : null}
          </div>
        </div>
      </div>
      <Toasts />
      <ActionDrawer />
    </>
  );
};

export const App: React.FC = () => (
  <ConsoleProvider>
    <ConsoleShell />
  </ConsoleProvider>
);

export default App;
