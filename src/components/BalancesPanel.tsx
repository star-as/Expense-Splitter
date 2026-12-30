import { useCallback, useEffect, useState } from "react"
import { supabase } from "../lib/supabaseClient"
import Avatar from "./Avatar"
import SpendingCharts from "./SpendingCharts"

type Group = { id: string; name: string }
type Member = { group_id: string; user_id: string; profiles: { full_name: string | null } | null }
type Expense = {
  group_id: string; paid_by: string; amount: number; expense_date: string
  expense_splits: { user_id: string; share_amount: number }[]
}
type Settlement = {
  id: string; group_id: string; from_user: string; to_user: string; amount: number; status: string
}

const card = "bg-white rounded-2xl border border-[#EAE5F0] p-6"
const button = "bg-[#8B78B8] text-white px-4 py-2 rounded-xl text-sm font-semibold disabled:opacity-50"
const paise = (n: number) => Math.round(Number(n) * 100)
const rupees = (p: number) => `₹${(Math.abs(p) / 100).toFixed(2)}`
const tone = (p: number) => (p > 0 ? "text-[#4F8A6E]" : p < 0 ? "text-[#C0606A]" : "text-[#81798C]")

// Greedy simplification: the biggest debtor pays the biggest creditor, until all are zero
function simplify(net: Record<string, number>) {
  const people = Object.entries(net).map(([id, value]) => ({ id, value }))
  const plan: { from: string; to: string; value: number }[] = []
  for (;;) {
    people.sort((a, b) => a.value - b.value)
    const debtor = people[0]
    const creditor = people[people.length - 1]
    if (!debtor || debtor.value >= 0 || creditor.value <= 0) return plan
    const value = Math.min(-debtor.value, creditor.value)
    plan.push({ from: debtor.id, to: creditor.id, value })
    debtor.value += value
    creditor.value -= value
  }
}

export default function BalancesPanel({ userId, settle }: { userId: string; settle: boolean }) {
  const [groups, setGroups] = useState<Group[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [settlements, setSettlements] = useState<Settlement[]>([])
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const [g, m, e, s] = await Promise.all([
      supabase.from("groups").select("id, name"),
      supabase.from("group_members").select("group_id, user_id, profiles(full_name)"),
      supabase.from("expenses").select("group_id, paid_by, amount, expense_date, expense_splits(user_id, share_amount)"),
      supabase.from("settlements").select("id, group_id, from_user, to_user, amount, status")
        .order("created_at", { ascending: false }),
    ])
    const error = g.error || m.error || e.error || s.error
    if (error) setMessage(error.message)
    setGroups(g.data ?? [])
    setMembers((m.data ?? []) as unknown as Member[])
    setExpenses((e.data ?? []) as Expense[])
    setSettlements((s.data ?? []) as Settlement[])
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function run(fn: string, args: object) {
    setBusy(true)
    const { error } = await supabase.rpc(fn, args)
    setMessage(error ? error.message : "Saved.")
    await load()
    setBusy(false)
  }

  const nameOf = (id: string) =>
    id === userId ? "You" : members.find((m) => m.user_id === id)?.profiles?.full_name ?? "Former member"

  const summaries = groups.map((group) => {
    const net: Record<string, number> = {}
    const add = (id: string, value: number) => (net[id] = (net[id] ?? 0) + value)
    members.filter((m) => m.group_id === group.id).forEach((m) => add(m.user_id, 0))
    expenses.filter((x) => x.group_id === group.id).forEach((x) => {
      add(x.paid_by, paise(x.amount))
      x.expense_splits.forEach((s) => add(s.user_id, -paise(s.share_amount)))
    })
    const history = settlements.filter((s) => s.group_id === group.id)
    history.filter((s) => s.status === "completed").forEach((s) => {
      add(s.from_user, paise(s.amount))
      add(s.to_user, -paise(s.amount))
    })
    return { group, net, history, plan: simplify(net) }
  })

  const mine = summaries.map((s) => s.net[userId] ?? 0)
  const owed = mine.filter((v) => v > 0).reduce((a, b) => a + b, 0)
  const owe = mine.filter((v) => v < 0).reduce((a, b) => a + b, 0)
  const spent = expenses.reduce((sum, x) => sum + paise(x.amount), 0)

  const byGroup = groups.map((g) => ({
    name: g.name,
    total: expenses.filter((x) => x.group_id === g.id).reduce((sum, x) => sum + paise(x.amount), 0) / 100,
  }))

  const months: Record<string, number> = {}
  expenses.forEach((x) => {
    const month = x.expense_date.slice(0, 7)
    months[month] = (months[month] ?? 0) + paise(x.amount)
  })
  const byMonth = Object.keys(months).sort().slice(-6)
    .map((name) => ({ name: new Date(`${name}-01`).toLocaleDateString("en-IN", { month: "short", year: "numeric" }), total: months[name] / 100 }))

  if (loading) return <p className="text-sm text-[#81798C]">Loading balances...</p>

  return (
    <div className="space-y-5">
      {message && <p className="text-sm bg-[#DCD3EF]/60 p-3 rounded-xl">{message}</p>}

      {!settle && (
        <div className="slip">
          <p className="text-sm text-[#DCD3EF]">
            {owed + owe > 0 ? "Overall, you get back" : owed + owe < 0 ? "Overall, you owe" : "You’re all square"}
          </p>
          <p className="text-4xl md:text-5xl font-extrabold tabular-nums mt-1">{rupees(owed + owe)}</p>
          <div className="mt-5 pt-4 border-t-2 border-dashed border-white/25 space-y-1 text-sm">
            {[["You are owed", rupees(owed)], ["You owe", rupees(owe)], ["Total group spending", rupees(spent)]].map(([label, value]) => (
              <p key={label} className="flex justify-between gap-3">
                <span className="text-[#DCD3EF]">{label}</span>
                <b className="tabular-nums">{value}</b>
              </p>
            ))}
          </div>
        </div>
      )}

      {!settle && expenses.length > 0 && <SpendingCharts byGroup={byGroup} byMonth={byMonth} />}

      {groups.length === 0 && <p className="text-sm text-[#81798C]">Create a group under My Groups to begin.</p>}

      {summaries.map(({ group, net, history, plan }) => (
        <div key={group.id} className={card}>
          <h3 className="font-bold text-[#403450] mb-2">{group.name}</h3>

          {Object.entries(net).map(([id, v]) => (
            <div key={id} className="flex items-center gap-3 py-2 text-sm">
              <Avatar name={members.find((m) => m.user_id === id)?.profiles?.full_name ?? "?"} />
              <span className="flex-1 min-w-0 truncate font-semibold">{nameOf(id)}</span>
              <span className={`px-3 py-1 rounded-full text-xs font-bold tabular-nums ${v > 0 ? "bg-[#E4F1EB]" : v < 0 ? "bg-[#F8E8E9]" : "bg-[#F1EEF5]"} ${tone(v)}`}>
                {v === 0 ? "Settled up" : `${v > 0 ? "Gets back" : "Owes"} ${rupees(v)}`}
              </span>
            </div>
          ))}

          {settle && (
            <>
              <h4 className="font-semibold text-sm mt-4">Suggested payments</h4>
              {plan.length === 0 && <p className="text-sm text-[#81798C]">Nothing to settle.</p>}
              {plan.map((p) => {
                const pending = history.some(
                  (s) => s.status === "pending" && s.from_user === p.from && s.to_user === p.to)
                return (
                  <div key={p.from + p.to} className="flex flex-wrap justify-between items-center gap-2 py-2 text-sm">
                    <span>{nameOf(p.from)} → {nameOf(p.to)}: <b>{rupees(p.value)}</b></span>
                    {(p.from === userId || p.to === userId) && !pending && (
                      <button className={button} disabled={busy}
                        onClick={() => run("create_settlement", {
                          p_group_id: group.id, p_from: p.from, p_to: p.to, p_amount: p.value / 100,
                        })}>
                        Record payment
                      </button>
                    )}
                  </div>
                )
              })}

              <h4 className="font-semibold text-sm mt-4">Settlement history</h4>
              {history.length === 0 && <p className="text-sm text-[#81798C]">No payments recorded.</p>}
              {history.map((s) => (
                <div key={s.id} className="flex flex-wrap justify-between items-center gap-2 py-2 text-sm">
                  <span>{nameOf(s.from_user)} → {nameOf(s.to_user)}: {rupees(paise(s.amount))} · {s.status === "completed" ? "Paid" : "Waiting for confirmation"}</span>
                  {s.status === "pending" && (s.from_user === userId || s.to_user === userId) && (
                    <button type="button" disabled={busy}
                      className="text-xs font-semibold text-[#C0606A] hover:underline disabled:opacity-50"
                      onClick={() => {
                        if (window.confirm("Delete this pending payment?"))
                          run("cancel_settlement", { p_id: s.id })
                      }}>
                      Delete
                    </button>
                  )}
                  {s.status === "pending" && s.to_user === userId && (
                    <button className={button} disabled={busy}
                      onClick={() => run("complete_settlement", { p_id: s.id })}>
                      Confirm received
                    </button>
                  )}
                </div>
              ))}
            </>
          )}
        </div>
      ))}
    </div>
  )
}
