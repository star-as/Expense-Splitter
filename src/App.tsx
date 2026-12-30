import { useEffect, useState } from "react"
import { HandCoins, House, LogOut, ReceiptText, Users } from "lucide-react"
import type { Session } from "@supabase/supabase-js"
import { supabase } from "./lib/supabaseClient"
import Auth from "./components/Auth"
import GroupsPanel from "./components/GroupsPanel"
import ExpensesPanel from "./components/ExpensesPanel"
import BalancesPanel from "./components/BalancesPanel"

function App() {
  const [session, setSession] = useState<Session | null>(null)
const [authLoading, setAuthLoading] = useState(true)

  // SUPABASE AUTHENTICATION
useEffect(() => {
  let mounted = true

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((_event, session) => {
    if (!mounted) return
    setSession(session)
    setAuthLoading(false)
  })

  supabase.auth.getSession().then(({ data, error }) => {
    if (!mounted) return

    if (error) {
      console.error("Session error:", error.message)
    }

    setSession(data.session)
    setAuthLoading(false)
  })

  return () => {
    mounted = false
    subscription.unsubscribe()
  }
}, [])

  const [activeMenu, setActiveMenu] = useState("Dashboard")

  const menuItems = [
    { Icon: House, label: "Dashboard", hint: "Where you stand right now." },
    { Icon: Users, label: "My Groups", hint: "Your rooms, trips and clubs." },
    { Icon: ReceiptText, label: "Expenses", hint: "Add a bill and choose who shares it." },
    { Icon: HandCoins, label: "Settle Up", hint: "Clear balances with fewer payments." },
  ]

  if (authLoading) {
  return (
    <div className="min-h-screen bg-[#F8F6FA] flex items-center justify-center">
      <p className="text-[#8B78B8] font-semibold">
        Loading SplitZy...
      </p>
    </div>
  )
}

if (!session) {
  return <Auth />
}

  const current = menuItems.find((m) => m.label === activeMenu) ?? menuItems[0]

  return (
    <div className="min-h-screen bg-[#F8F6FA] flex">
      <aside className="hidden md:flex w-60 shrink-0 h-screen sticky top-0 bg-[#DCD3EF]/45 flex-col p-5">
        <div className="flex items-center gap-3 mb-10">
          <div className="w-10 h-10 bg-[#403450] rounded-xl flex items-center justify-center text-white font-extrabold text-xl">S</div>
          <div>
            <p className="text-xl font-extrabold">SplitZy</p>
            <p className="text-[11px]">Every Split, Sorted.</p>
          </div>
        </div>
        <nav className="space-y-1">
          {menuItems.map(({ Icon, label }) => (
            <button key={label} onClick={() => setActiveMenu(label)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold ${activeMenu === label ? "bg-white shadow-sm" : "hover:bg-white/60"}`}>
              <Icon size={19} strokeWidth={1.8} /> {label}
            </button>
          ))}
        </nav>
      </aside>

      <main className="flex-1 min-w-0 p-4 md:p-8 pb-24 md:pb-8">
        <div className="max-w-5xl mx-auto">
          <header className="flex items-start justify-between gap-3 mb-6">
            <div className="min-w-0">
              <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">{current.label}</h1>
              <p className="text-sm text-[#81798C] mt-1">{current.hint}</p>
            </div>
            <button onClick={() => supabase.auth.signOut()} title={session.user.email}
              className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[#EAE5F0] bg-white text-sm font-semibold shrink-0">
              <LogOut size={16} /> Log out
            </button>
          </header>

          {activeMenu === "My Groups" ? (
            <GroupsPanel userId={session.user.id} />
          ) : activeMenu === "Expenses" ? (
            <ExpensesPanel userId={session.user.id} />
          ) : (
            <BalancesPanel key={activeMenu} userId={session.user.id} settle={activeMenu === "Settle Up"} />
          )}
        </div>
      </main>

      <nav className="md:hidden fixed bottom-0 inset-x-0 z-10 grid grid-cols-4 bg-white border-t border-[#EAE5F0]">
        {menuItems.map(({ Icon, label }) => (
          <button key={label} onClick={() => setActiveMenu(label)}
            className={`flex flex-col items-center gap-1 py-2 text-[11px] font-semibold ${activeMenu === label ? "bg-[#DCD3EF]/60" : "text-[#81798C]"}`}>
            <Icon size={20} strokeWidth={1.8} /> {label}
          </button>
        ))}
      </nav>
    </div>
  )
}

export default App
