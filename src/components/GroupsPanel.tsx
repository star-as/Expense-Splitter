import { useCallback, useEffect, useState } from "react"
import { supabase } from "../lib/supabaseClient"
import Avatar from "./Avatar"

type Group = { id: string; name: string; description: string | null }
type Member = {
  group_id: string
  user_id: string
  role: "admin" | "member"
  profiles: { full_name: string | null; email: string } | null
}
type Invite = { id: string; group_name: string; invited_by_name: string | null }

const card = "bg-white rounded-2xl border border-[#EAE5F0] p-6"
const input = "flex-1 min-w-0 px-4 py-3 rounded-xl border border-[#EAE5F0] outline-none focus:border-[#8B78B8] text-sm"
const button = "bg-[#8B78B8] text-white px-5 py-3 rounded-xl text-sm font-semibold hover:bg-[#7764A5] disabled:opacity-50"

export default function GroupsPanel({ userId }: { userId: string }) {
  const [groups, setGroups] = useState<Group[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [invites, setInvites] = useState<Invite[]>([])
  const [name, setName] = useState("")
  const [emails, setEmails] = useState<Record<string, string>>({})
  const [message, setMessage] = useState("")
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const [g, m, i] = await Promise.all([
      supabase.from("groups").select("id, name, description").order("created_at", { ascending: false }),
      supabase.from("group_members").select("group_id, user_id, role, profiles(full_name, email)"),
      supabase.rpc("get_my_invitations"),
    ])
    const error = g.error || m.error || i.error
    if (error) setMessage(error.message)
    setGroups(g.data ?? [])
    setMembers((m.data ?? []) as unknown as Member[])
    setInvites((i.data ?? []) as Invite[])
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // Runs a database function, shows the result, then reloads
  async function run(fn: string, args: object, success: string) {
    setBusy(true)
    setMessage("")
    const { error } = await supabase.rpc(fn, args)
    setMessage(error ? error.message : success)
    await load()
    setBusy(false)
    return !error
  }

  if (loading) return <p className="text-sm text-[#81798C]">Loading groups...</p>

  return (
    <div className="space-y-5">
      {message && (
        <p className="text-sm bg-[#DCD3EF]/60 text-[#403450] p-3 rounded-xl">{message}</p>
      )}

      {invites.length > 0 && (
        <div className={card}>
          <h3 className="font-bold text-[#403450] mb-3">Invitations for you</h3>
          {invites.map((invite) => (
            <div key={invite.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
              <p className="text-sm">
                <b>{invite.group_name}</b> from {invite.invited_by_name}
              </p>
              <div className="flex gap-2">
                <button className={button} disabled={busy}
                  onClick={() => run("accept_group_invitation", { p_invitation_id: invite.id }, "You joined the group.")}>
                  Accept
                </button>
                <button className="px-4 py-2 rounded-xl border border-[#EAE5F0] text-sm font-semibold" disabled={busy}
                  onClick={() => run("decline_group_invitation", { p_invitation_id: invite.id }, "Invitation declined.")}>
                  Decline
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <form className={`${card} flex flex-wrap gap-3`}
        onSubmit={async (e) => {
          e.preventDefault()
          if (await run("create_group", { p_name: name }, "Group created.")) setName("")
        }}>
        <input className={input} value={name} onChange={(e) => setName(e.target.value)}
          placeholder="New group name, e.g. Room 204" required />
        <button className={button} disabled={busy}>Create Group</button>
      </form>

      {groups.length === 0 && <p className="text-sm text-[#81798C]">No groups yet. Name your first one above, then invite your roommates.</p>}

      {groups.map((group) => {
        const list = members.filter((m) => m.group_id === group.id)
        const isAdmin = list.some((m) => m.user_id === userId && m.role === "admin")

        return (
          <div key={group.id} className={card}>
            <h3 className="font-bold text-[#403450]">{group.name}</h3>

            {list.map((m) => (
              <div key={m.user_id} className="flex items-center gap-3 py-3 border-b border-[#EAE5F0] text-sm">
                <Avatar name={m.profiles?.full_name ?? "?"} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{m.profiles?.full_name}</p>
                  <p className="text-xs text-[#81798C] truncate">{m.profiles?.email}</p>
                </div>
                <span className="text-xs font-semibold capitalize px-3 py-1 rounded-full bg-[#F1EEF5]">{m.role}</span>
              </div>
            ))}

            {isAdmin && (
              <form className="flex flex-wrap gap-3 mt-4"
                onSubmit={async (e) => {
                  e.preventDefault()
                  const sent = await run("create_group_invitation",
                    { p_group_id: group.id, p_email: emails[group.id] },
                    "Invitation saved. They will see it under My Groups.")
                  if (sent) setEmails((prev) => ({ ...prev, [group.id]: "" }))
                }}>
                <input className={input} type="email" required placeholder="Friend's registered email"
                  value={emails[group.id] ?? ""}
                  onChange={(e) => setEmails((prev) => ({ ...prev, [group.id]: e.target.value }))} />
                <button className={button} disabled={busy}>Invite</button>
              </form>
            )}

            <button type="button" disabled={busy}
              className="mt-4 text-xs font-semibold text-[#C0606A] hover:underline disabled:opacity-50"
              onClick={() => {
                const warning = list.length === 1
                  ? "You are the only member. Leaving deletes this group and its history. Continue?"
                  : "Leave this group?"
                if (window.confirm(warning))
                  run("leave_group", { p_group_id: group.id }, "You left the group.")
              }}>
              Leave group
            </button>
          </div>
        )
      })}
    </div>
  )
}
