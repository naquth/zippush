import { ThemeProvider } from "@/components/theme-provider"
import { WorkspaceProvider } from "@/lib/workspace"
import { PwaRegister } from "@/components/pwa-register"
import { AppShell } from "@/components/shell/app-shell"
import { PushPanel } from "@/components/dashboard/push-panel"
import { RepoBrowser } from "@/components/dashboard/repo-browser"
import { RepoList } from "@/components/dashboard/repo-list"
import { Preferences } from "@/components/dashboard/preferences"

export default function App() {
  return (
    <ThemeProvider>
      <WorkspaceProvider>
        <AppShell
          views={{
            upload: <PushPanel />,
            explorer: <RepoBrowser />,
            repositories: <RepoList />,
            settings: <Preferences />,
          }}
        />
        <PwaRegister />
      </WorkspaceProvider>
    </ThemeProvider>
  )
}
