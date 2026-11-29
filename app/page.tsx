import { AppShell } from "@/components/shell/app-shell"
import { PushPanel } from "@/components/dashboard/push-panel"
import { RepoBrowser } from "@/components/dashboard/repo-browser"
import { RepoList } from "@/components/dashboard/repo-list"
import { Preferences } from "@/components/dashboard/preferences"

export default function Page() {
  return (
    <AppShell
      views={{
        upload: <PushPanel />,
        explorer: <RepoBrowser />,
        repositories: <RepoList />,
        settings: <Preferences />,
      }}
    />
  )
}
