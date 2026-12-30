export default function Avatar({ name }: { name: string }) {
  const initials = name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()
  return (
    <span aria-hidden className="w-9 h-9 shrink-0 rounded-full bg-[#DCD3EF] text-[#403450] text-xs font-bold flex items-center justify-center">
      {initials}
    </span>
  )
}
