import React, { useEffect, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  CheckCircle,
  Cloud,
  Coins,
  Gauge,
  ShieldAlert,
  ShieldCheck,
  Sun,
  TrendingUp,
  Zap
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts'
import { apiGet, apiPost } from '../api/client'
import { DEMO_USER } from '../config'
import { formatCurrent, formatPower } from '../utils/format'

const LIVE_POLL_MS = 250

function StatusBadge({ isAnomaly, power, softStreak }) {
  if (!power) {
    return (
      <div className="flex items-center gap-2 px-4 py-2 rounded-full border text-sm font-semibold bg-yellow-500/10 text-yellow-400 border-yellow-500/30">
        <Activity size={16} /> Waiting for readings
      </div>
    )
  }

  if (softStreak > 0) {
    return (
      <div className="flex items-center gap-2 px-4 py-2 rounded-full border text-sm font-semibold bg-amber-500/10 text-amber-300 border-amber-500/30">
        <Activity size={16} /> Validating spike ({softStreak}/3)
      </div>
    )
  }

  if (isAnomaly) {
    return (
      <div className="flex items-center gap-2 px-4 py-2 rounded-full border text-sm font-semibold bg-red-500/10 text-red-400 border-red-500/30 animate-pulse">
        <ShieldAlert size={16} /> Anomaly detected
      </div>
    )
  }

  return (
    <div className="flex items-center gap-2 px-4 py-2 rounded-full border text-sm font-semibold bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
      <CheckCircle size={16} /> Verified
    </div>
  )
}

function MetricCard({ label, value, unit, sub, icon, color }) {
  return (
    <div className="bg-[#0F1F3D] border border-[#1E3A5F] rounded-2xl p-5 flex flex-col gap-3 min-h-[150px]">
      <div className="flex items-center justify-between gap-3">
        <span className="text-gray-400 text-sm">{label}</span>
        <span className={`p-2 rounded-lg ${color}`}>{icon}</span>
      </div>
      <div>
        <span className="text-3xl font-bold text-white font-mono break-words">{value}</span>
        {unit && <span className="text-gray-400 text-sm ml-1">{unit}</span>}
      </div>
      {sub && <p className="text-xs text-gray-500 leading-relaxed">{sub}</p>}
    </div>
  )
}

function WeatherPanel({ weather }) {
  if (!weather || !weather.ok) {
    return (
      <div className="bg-[#0F1F3D] border border-[#1E3A5F] rounded-2xl p-5">
        <h3 className="text-white font-semibold mb-2 flex items-center gap-2">
          <Cloud size={16} className="text-blue-400" /> Live Weather
        </h3>
        <p className="text-gray-500 text-sm">Loading Open-Meteo data...</p>
      </div>
    )
  }

  const { cloud_cover, direct_radiation } = weather
  const irradiancePct = Math.min(100, Math.round((direct_radiation / 1000) * 100))
  const solarFeasible = direct_radiation > 10 && cloud_cover < 85

  return (
    <div className="bg-[#0F1F3D] border border-[#1E3A5F] rounded-2xl p-5">
      <h3 className="text-white font-semibold mb-4 flex items-center gap-2">
        <Cloud size={16} className="text-blue-400" /> Live Weather | Open-Meteo
      </h3>
      <div className="grid grid-cols-3 gap-4">
        <div className="text-center">
          <Sun size={24} className="mx-auto text-yellow-400 mb-1" />
          <p className="text-2xl font-bold text-white font-mono">{direct_radiation.toFixed(0)}</p>
          <p className="text-gray-500 text-xs">W/m2 radiation</p>
        </div>
        <div className="text-center">
          <Cloud size={24} className="mx-auto text-blue-400 mb-1" />
          <p className="text-2xl font-bold text-white font-mono">{cloud_cover}%</p>
          <p className="text-gray-500 text-xs">cloud cover</p>
        </div>
        <div className="text-center">
          <Zap size={24} className={`mx-auto mb-1 ${solarFeasible ? 'text-emerald-400' : 'text-gray-500'}`} />
          <p className={`text-sm font-bold ${solarFeasible ? 'text-emerald-400' : 'text-gray-500'}`}>
            {solarFeasible ? 'OPTIMAL' : 'LOW LIGHT'}
          </p>
          <p className="text-gray-500 text-xs">solar feasibility</p>
        </div>
      </div>
      <div className="mt-4">
        <div className="flex justify-between text-xs text-gray-500 mb-1">
          <span>Irradiance</span><span>{irradiancePct}%</span>
        </div>
        <div className="w-full bg-[#0A1628] rounded-full h-2">
          <div
            className="h-2 rounded-full bg-gradient-to-r from-yellow-500 to-orange-400 transition-all duration-1000"
            style={{ width: `${irradiancePct}%` }}
          />
        </div>
      </div>
    </div>
  )
}

function InjectionPanel({ injecting, onInject, lastAnomaly }) {
  return (
    <div className="bg-[#0F1F3D] border border-red-500/20 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        <span className="p-2 rounded-lg bg-red-500/10 text-red-300">
          <Gauge size={18} />
        </span>
        <div>
          <h3 className="text-white font-semibold">Grid Injection Demo</h3>
          <p className="text-gray-500 text-sm mt-1">
            Pushes a 24V DC-adapter style reading through the normal verification pipeline.
          </p>
          {lastAnomaly?.reason && (
            <p className="text-red-300 text-xs mt-2 font-mono">{lastAnomaly.reason}</p>
          )}
        </div>
      </div>
      <button
        onClick={onInject}
        disabled={injecting}
        className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-red-500/10 text-red-200 border border-red-500/30 hover:bg-red-500 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm font-semibold"
      >
        <ShieldAlert size={16} />
        {injecting ? 'Injecting...' : 'Inject Anomaly'}
      </button>
    </div>
  )
}

export default function Dashboard() {
  const [metrics, setMetrics] = useState({
    power: 0,
    voltage: 0,
    current: 0,
    dailyYield: 0,
    balance: 15.5,
    lastCoinDelta: 0,
    verifiedCount: 0,
    anomalyCount: 0
  })
  const [history, setHistory] = useState([])
  const [anomalies, setAnomalies] = useState([])
  const [weather, setWeather] = useState(null)
  const [latestTx, setLatestTx] = useState('None')
  const [lastAnomaly, setLastAnomaly] = useState(false)
  const [coinFlash, setCoinFlash] = useState(false)
  const [prevBalance, setPrevBalance] = useState(15.5)
  const [injecting, setInjecting] = useState(false)
  const [softStreak, setSoftStreak] = useState(0)

  const user = JSON.parse(localStorage.getItem('civitas_user') || JSON.stringify(DEMO_USER))

  useEffect(() => {
    const fetchLive = async () => {
      try {
        const d = await apiGet('/api/live')
        const newMetrics = d.metrics || {}

        setPrevBalance(previous => {
          if (typeof newMetrics.balance === 'number' && newMetrics.balance !== previous) {
            setCoinFlash(true)
            setTimeout(() => setCoinFlash(false), 600)
            return newMetrics.balance
          }
          return previous
        })

        setMetrics(newMetrics)
        setHistory(d.history || [])
        setAnomalies(d.recent_anomalies || [])
        setLatestTx(d.latest_tx || 'None')
        setSoftStreak(d.soft_anomaly_streak || 0)
        if (d.weather && Object.keys(d.weather).length > 0) setWeather(d.weather)

        const h = d.history || []
        setLastAnomaly(h.length > 0 ? h[h.length - 1].is_anomaly : false)
      } catch {
        // Keep last known state while the backend is starting.
      }
    }

    fetchLive()
    const id = setInterval(fetchLive, LIVE_POLL_MS)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    const fetchWeather = async () => {
      try {
        setWeather(await apiGet('/api/weather'))
      } catch {}
    }

    fetchWeather()
    const id = setInterval(fetchWeather, 30000)
    return () => clearInterval(id)
  }, [])

  const injectGridAnomaly = async () => {
    setInjecting(true)
    try {
      const wallet = encodeURIComponent(user.wallet || DEMO_USER.wallet)
      const injected = await apiPost(`/api/inject/grid?wallet_address=${wallet}`)
      setMetrics(m => ({
        ...m,
        power: injected.power,
        voltage: injected.voltage,
        current: injected.current,
        balance: injected.balance,
        lastCoinDelta: injected.coin_delta,
        anomalyCount: (m.anomalyCount || 0) + 1
      }))
      setHistory(h => [...h.slice(-59), injected])
      setAnomalies(a => [...a.slice(-9), injected])
      setLastAnomaly(true)
    } finally {
      setInjecting(false)
    }
  }

  const co2Saved = (Math.max(metrics.dailyYield || 0, 0) * 0.82 / 1000).toFixed(4)
  const txShort = latestTx !== 'None' ? `${latestTx.slice(0, 14)}...` : 'Awaiting reading'
  const lastAnomalyRecord = anomalies.length > 0 ? anomalies[anomalies.length - 1] : null

  return (
    <div className="p-8 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-2xl font-bold text-white">Live Dashboard</h2>
          <p className="text-gray-400 text-sm mt-1">
            Real-time monitoring | ESP32 + INA219 + LCD | Open-Meteo weather
          </p>
        </div>
        <StatusBadge isAnomaly={lastAnomaly} power={metrics.power} softStreak={softStreak} />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="GreenCoin Balance"
          value={(metrics.balance || 0).toFixed(4)}
          unit="GRN"
          sub={coinFlash ? `${(metrics.lastCoinDelta || 0) >= 0 ? '+' : ''}${(metrics.lastCoinDelta || 0).toFixed(4)} GRN last reading` : 'Verified generation earns; fraud is penalized'}
          icon={<Coins size={18} className={coinFlash ? 'text-green-300 animate-bounce' : 'text-yellow-400'} />}
          color={coinFlash ? 'bg-green-500/20' : 'bg-yellow-500/10'}
        />
        <MetricCard
          label="Power Output"
          value={formatPower(metrics.power || 0)}
          sub={`${(metrics.voltage || 0).toFixed(3)}V | ${formatCurrent(metrics.current || 0)}`}
          icon={<Zap size={18} className="text-blue-400" />}
          color="bg-blue-500/10"
        />
        <MetricCard
          label="CO2 Offset"
          value={co2Saved}
          unit="kg"
          sub="Based on accumulated verified watt-hours"
          icon={<TrendingUp size={18} className="text-emerald-400" />}
          color="bg-emerald-500/10"
        />
        <MetricCard
          label="Verification Mix"
          value={`${metrics.verifiedCount || 0}/${metrics.anomalyCount || 0}`}
          unit="ok/flag"
          sub={`Last TX: ${txShort}`}
          icon={<Activity size={18} className="text-purple-400" />}
          color="bg-purple-500/10"
        />
      </div>

      <InjectionPanel
        injecting={injecting}
        onInject={injectGridAnomaly}
        lastAnomaly={lastAnomalyRecord}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#0F1F3D] border border-[#1E3A5F] rounded-2xl p-5">
          <h3 className="text-white font-semibold mb-4">Voltage (V)</h3>
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={history}>
              <defs>
                <linearGradient id="vGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#F5A623" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#F5A623" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E3A5F" />
              <XAxis dataKey="time_iso" hide />
              <YAxis stroke="#4B5563" tick={{ fill: '#9CA3AF', fontSize: 11 }} />
              <Tooltip
                contentStyle={{ background: '#0A1628', border: '1px solid #1E3A5F', borderRadius: 8 }}
                formatter={v => [`${Number(v).toFixed(3)} V`, 'Voltage']}
              />
              <Area type="monotone" dataKey="voltage" stroke="#F5A623" fill="url(#vGrad)" strokeWidth={2} dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-[#0F1F3D] border border-[#1E3A5F] rounded-2xl p-5">
          <h3 className="text-white font-semibold mb-4">Power (uW)</h3>
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={history.map(h => ({ ...h, power_uw: h.power * 1_000_000 }))}>
              <defs>
                <linearGradient id="pGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#2ECC71" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#2ECC71" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E3A5F" />
              <XAxis dataKey="time_iso" hide />
              <YAxis stroke="#4B5563" tick={{ fill: '#9CA3AF', fontSize: 11 }} />
              <Tooltip
                contentStyle={{ background: '#0A1628', border: '1px solid #1E3A5F', borderRadius: 8 }}
                formatter={v => [`${Number(v).toFixed(1)} uW`, 'Power']}
              />
              <Area type="monotone" dataKey="power_uw" stroke="#2ECC71" fill="url(#pGrad)" strokeWidth={2} dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <WeatherPanel weather={weather} />

        <div className="bg-[#0F1F3D] border border-[#1E3A5F] rounded-2xl p-5">
          <h3 className="text-white font-semibold mb-4 flex items-center gap-2">
            <AlertTriangle size={16} className="text-red-400" />
            Anomaly Log
            {anomalies.length > 0 && (
              <span className="ml-auto bg-red-500/20 text-red-300 text-xs font-bold px-2 py-0.5 rounded-full">
                {anomalies.length} flagged
              </span>
            )}
          </h3>
          <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
            {anomalies.length === 0 ? (
              <div className="flex items-center justify-center py-8 text-gray-500 text-sm italic">
                <ShieldCheck size={16} className="mr-2 text-emerald-500" />
                No anomalies - system secure
              </div>
            ) : (
              [...anomalies].reverse().map((a, idx) => (
                <div key={`${a.id}-${idx}`} className="px-3 py-2 rounded-lg bg-red-500/5 border border-red-500/15 text-xs">
                  <div className="flex justify-between items-center mb-0.5 gap-3">
                    <span className="text-red-300 font-semibold">
                      {a.source === 'grid_injection_demo' ? 'GRID INJECTION' : 'FRAUD DETECTED'}
                    </span>
                    <span className="text-gray-500">
                      {new Date((a.timestamp || a.t || 0) * 1000).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="text-gray-400">{a.reason || 'Unknown anomaly'}</p>
                  <p className="text-gray-600 mt-0.5 font-mono">
                    {(a.voltage || 0).toFixed(3)}V | {formatPower(a.power || 0)} | {(a.coin_delta || 0).toFixed(4)} GRN
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
