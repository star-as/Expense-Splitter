
import { useState } from "react"
import { supabase } from "../lib/supabaseClient"

export default function Auth() {
  const [isLogin, setIsLogin] = useState(true)
  const [fullName, setFullName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setMessage("")
    setError("")

    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        })

        if (error) throw error
      } else {
        if (!fullName.trim()) {
          throw new Error("Please enter your full name.")
        }

        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: fullName.trim(),
            },
          },
        })

        if (error) throw error

        if (data.session) {
          setMessage("Account created successfully!")
        } else {
          setMessage(
            "Account created! Please check your email to verify your account before logging in."
          )
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F8F6FA] flex items-center justify-center p-5">

      <div className="w-full max-w-5xl bg-white rounded-3xl shadow-xl overflow-hidden grid md:grid-cols-2">

        {/* LEFT BRAND PANEL */}
        <div className="bg-[#403450] p-10 md:p-14 flex flex-col justify-between text-white">

          <div>
            <div className="flex items-center gap-3 mb-16">
              <div className="w-11 h-11 bg-white rounded-xl flex items-center justify-center text-[#8B78B8] text-2xl font-bold">
                S
              </div>

              <div>
                <h1 className="text-2xl font-extrabold">
                  SplitZy
                </h1>
                <p className="text-xs text-white/80">
                  Every Split, Sorted.
                </p>
              </div>
            </div>

            <h2 className="text-4xl font-bold leading-tight mb-5">
              Hostel expenses?
              <br />
              Sorted.
            </h2>

            <p className="text-white/80 leading-relaxed">
              Split bills, manage shared expenses and
              keep track of who owes whom.
              All in one place.
            </p>
          </div>

          <div className="mt-16">
            <div className="flex -space-x-3 mb-4">
              {["A", "R", "S", "M"].map((letter, index) => (
                <div
                  key={index}
                  className="w-10 h-10 rounded-full bg-white text-[#8B78B8] border-2 border-[#8B78B8] flex items-center justify-center font-bold"
                >
                  {letter}
                </div>
              ))}
            </div>

            <p className="text-sm text-white/80">
              Made for hostel life. Made for your people.
            </p>
          </div>

        </div>

        {/* RIGHT AUTH PANEL */}
        <div className="p-8 md:p-12 flex flex-col justify-center">

          <h2 className="text-3xl font-bold text-[#403450]">
            {isLogin ? "Welcome back!" : "Create your account"}
          </h2>

          <p className="text-sm text-[#81798C] mt-2 mb-8">
            {isLogin
              ? "Log in to manage your shared expenses."
              : "Join SplitZy and make group expenses easier."}
          </p>

          <form onSubmit={handleSubmit} className="space-y-5">

            {!isLogin && (
              <div>
                <label className="block text-sm font-semibold text-[#403450] mb-2">
                  Full Name
                </label>

                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  required
                  className="w-full px-4 py-3 rounded-xl border border-[#EAE5F0] outline-none focus:border-[#8B78B8] text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-[#403450] mb-2">
                Email Address
              </label>

              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                className="w-full px-4 py-3 rounded-xl border border-[#EAE5F0] outline-none focus:border-[#8B78B8] text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#403450] mb-2">
                Password
              </label>

              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                minLength={6}
                required
                className="w-full px-4 py-3 rounded-xl border border-[#EAE5F0] outline-none focus:border-[#8B78B8] text-sm"
              />
            </div>

            {error && (
              <p className="text-sm text-red-600 bg-red-50 p-3 rounded-xl">
                {error}
              </p>
            )}

            {message && (
              <p className="text-sm text-green-700 bg-green-50 p-3 rounded-xl">
                {message}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#8B78B8] hover:bg-[#7764A5] disabled:opacity-60 text-white py-3.5 rounded-xl font-semibold transition"
            >
              {loading
                ? "Please wait..."
                : isLogin
                  ? "Log In"
                  : "Create Account"}
            </button>

          </form>

          <div className="mt-7 text-center">
            <p className="text-sm text-[#81798C]">
              {isLogin
                ? "Don't have an account?"
                : "Already have an account?"}

              <button
                type="button"
                onClick={() => {
                  setIsLogin(!isLogin)
                  setError("")
                  setMessage("")
                }}
                className="ml-2 font-bold text-[#8B78B8] hover:underline"
              >
                {isLogin ? "Sign Up" : "Log In"}
              </button>
            </p>
          </div>

          <p className="text-xs text-center text-[#A49BAF] mt-10">
            © 2026 SplitZy. Built for better hostel living.
          </p>

        </div>
      </div>
    </div>
  )
}
