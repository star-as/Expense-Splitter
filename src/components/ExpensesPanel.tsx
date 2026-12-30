import { useCallback, useEffect, useState } from "react"
import { supabase } from "../lib/supabaseClient"

type Group = { id: string; name: string }
type Person = { full_name: string | null; email: string } | null
type Member = { group_id: string; user_id: string; profiles: Person }
type Expense = {
  id: string
  group_id: string
  description: string
  amount: number
  paid_by: string
  split_type: string
  expense_date: string
  expense_splits: { user_id: string; share_amount: number }[]
}
type SplitType = "equal" | "exact" | "percentage"

const card = "bg-white rounded-2xl border border-[#EAE5F0] p-6"
const input = "w-full px-4 py-3 rounded-xl border border-[#EAE5F0] bg-white outline-none focus:border-[#8B78B8] text-sm"

export default function ExpensesPanel({ userId }: { userId: string }) {
  const [groups, setGroups] = useState<Group[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [groupId, setGroupId] = useState("")
  const [description, setDescription] = useState("")
  const [amount, setAmount] = useState("")
  const [paidBy, setPaidBy] = useState(userId)
  const [type, setType] = useState<SplitType>("equal")
  const [excluded, setExcluded] = useState<string[]>([])
  const [values, setValues] = useState<Record<string, string>>({})
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const [g, m, e] = await Promise.all([
      supabase.from("groups").select("id, name"),
      supabase.from("group_members").select("group_id, user_id, profiles(full_name, email)"),
      supabase.from("expenses")
        .select("id, group_id, description, amount, paid_by, split_type, expense_date, expense_splits(user_id, share_amount)")
        .order("created_at", { ascending: false }),
    ])
    const error = g.error || m.error || e.error
    if (error) setMessage(error.message)
    setGroups(g.data ?? [])
    setMembers((m.data ?? []) as unknown as Member[])
    setExpenses((e.data ?? []) as Expense[])
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const list = members.filter((m) => m.group_id === groupId)
  const nameOf = (id: string) =>
    members.find((m) => m.user_id === id)?.profiles?.full_name ?? "Former member"
  const entered = list.reduce((sum, m) => sum + Number(values[m.user_id] || 0), 0)
  const target = type === "exact" ? Number(amount) : 100

  async function remove(id: string) {
    if (!window.confirm("Delete this expense? Balances will change for everyone in it.")) return
    setBusy(true)
    const { error } = await supabase.rpc("delete_expense", { p_id: id })
    setMessage(error ? error.message : "Expense deleted.")
    await load()
    setBusy(false)
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMessage("")
    const splits = list
      .filter((m) => (type === "equal" ? !excluded.includes(m.user_id) : Number(values[m.user_id]) > 0))
      .map((m) => ({ user_id: m.user_id, value: type === "equal" ? 0 : Number(values[m.user_id]) }))

    const { error } = await supabase.rpc("create_expense", {
      p_group_id: groupId,
      p_description: description,
      p_amount: Number(amount),
      p_paid_by: paidBy,
      p_split_type: type,
      p_splits: splits,
    })

    setMessage(error ? error.message : "Expense saved.")
    if (!error) {
      setDescription("")
      setAmount("")
      setValues({})
      await load()
    }
    setBusy(false)
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
      <form onSubmit={save} className={`${card} space-y-3`}>
        <h3 className="font-bold text-[#403450]">Add an Expense</h3>

        <select className={input} required value={groupId}
          onChange={(e) => {
            setGroupId(e.target.value)
            setPaidBy(userId)
            setExcluded([])
            setValues({})
          }}>
          <option value="">Choose a group</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>

        <input className={input} required placeholder="Description, e.g. Pizza"
          value={description} onChange={(e) => setDescription(e.target.value)} />
        <input className={input} required type="number" min="0.01" step="0.01" placeholder="Amount (₹)"
          value={amount} onChange={(e) => setAmount(e.target.value)} />

        {groupId && (
          <>
            <label className="block text-sm font-semibold">Paid by</label>
            <select className={input} value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
              {list.map((m) => <option key={m.user_id} value={m.user_id}>{nameOf(m.user_id)}</option>)}
            </select>

            <label className="block text-sm font-semibold">Split type</label>
            <select className={input} value={type}
              onChange={(e) => {
                setType(e.target.value as SplitType)
                setValues({})
              }}>
              <option value="equal">Equally</option>
              <option value="exact">Exact amounts (₹)</option>
              <option value="percentage">Percentages (%)</option>
            </select>

            {list.map((m) => (
              <div key={m.user_id} className="flex items-center justify-between gap-3 text-sm">
                <span>{nameOf(m.user_id)}</span>
                {type === "equal" ? (
                  <input type="checkbox" className="w-5 h-5 accent-[#8B78B8]"
                    checked={!excluded.includes(m.user_id)}
                    onChange={(e) => setExcluded((prev) =>
                      e.target.checked ? prev.filter((id) => id !== m.user_id) : [...prev, m.user_id])} />
                ) : (
                  <input type="number" min="0" step="0.01" placeholder="0"
                    className="w-28 px-3 py-2 rounded-xl border border-[#EAE5F0]"
                    value={values[m.user_id] ?? ""}
                    onChange={(e) => setValues((prev) => ({ ...prev, [m.user_id]: e.target.value }))} />
                )}
              </div>
            ))}

            {type !== "equal" && (
              <p className="text-xs text-[#81798C]">Entered {entered.toFixed(2)} of {target.toFixed(2)}</p>
            )}
          </>
        )}

        {message && <p className="text-sm bg-[#DCD3EF]/60 p-3 rounded-xl">{message}</p>}

        <button disabled={busy} className="w-full py-3 rounded-xl bg-[#8B78B8] text-white font-semibold disabled:opacity-50">
          {busy ? "Saving..." : "Save Expense"}
        </button>
      </form>

      <div className={card}>
        <h3 className="font-bold text-[#403450]">Expense History</h3>
        {loading && <p className="text-sm text-[#81798C] mt-3">Loading expenses...</p>}
        {!loading && expenses.length === 0 && <p className="text-sm text-[#81798C] mt-3">No expenses yet. Add your first bill using the form.</p>}
        {expenses.map((x) => (
          <div key={x.id} className="py-4 border-b border-[#EAE5F0] text-sm">
            <div className="flex justify-between gap-3 font-bold">
              <span>{x.description}</span>
              <span className="text-[#8B78B8]">₹{Number(x.amount).toFixed(2)}</span>
            </div>
            <p className="text-xs text-[#81798C] mt-1">
              {groups.find((g) => g.id === x.group_id)?.name} · {nameOf(x.paid_by)} paid · split {x.split_type === "equal" ? "equally" : x.split_type === "exact" ? "by amount" : "by percentage"} · {new Date(x.expense_date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
            </p>
            {x.expense_splits.map((s) => (
              <p key={s.user_id} className="text-xs mt-1">
                {nameOf(s.user_id)}: ₹{Number(s.share_amount).toFixed(2)}
              </p>
            ))}
            <button type="button" disabled={busy} onClick={() => remove(x.id)}
              className="mt-2 text-xs font-semibold text-[#C0606A] hover:underline disabled:opacity-50">
              Delete expense
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
