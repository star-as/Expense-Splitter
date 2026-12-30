import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

type Point = { name: string; total: number }

function Chart({ title, data }: { title: string; data: Point[] }) {
  return (
    <div className="bg-white rounded-2xl border border-[#EAE5F0] p-6 min-w-0">
      <h3 className="font-bold text-[#403450] mb-4">{title}</h3>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data}>
          <XAxis dataKey="name" tick={{ fontSize: 12 }} />
          <YAxis tick={{ fontSize: 12 }} width={50} />
          <Tooltip formatter={(value) => [`₹${Number(value).toFixed(2)}`, "Spent"]} />
          <Bar dataKey="total" fill="#8B78B8" radius={[8, 8, 0, 0]} maxBarSize={48} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export default function SpendingCharts({ byGroup, byMonth }: { byGroup: Point[]; byMonth: Point[] }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <Chart title="Spending by group" data={byGroup} />
      <Chart title="Spending by month" data={byMonth} />
    </div>
  )
}
