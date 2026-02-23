/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  ArrowRightLeft, AlertCircle, Info, Wallet, History, 
  CheckCircle2, Clock, Trash2, TrendingUp, TrendingDown,
  RefreshCw, Activity, Zap, ShieldCheck, Globe, ChevronDown,
  Search, CreditCard
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, 
  Tooltip, ResponsiveContainer 
} from 'recharts';

const FEE_THRESHOLD = 1000;
const FLAT_FEE = 10;
const PERCENTAGE_FEE = 0.02;

interface Asset {
  id: string;
  symbol: string;
  name: string;
  color: string;
  icon: string;
  priceId: string;
}

const ASSETS: Asset[] = [
  { id: 'btc', symbol: 'BTC', name: 'Bitcoin', color: 'bg-orange-500', icon: '₿', priceId: 'bitcoin' },
  { id: 'eth', symbol: 'ETH', name: 'Ethereum', color: 'bg-blue-500', icon: 'Ξ', priceId: 'ethereum' },
  { id: 'sol', symbol: 'SOL', name: 'Solana', color: 'bg-purple-500', icon: 'S', priceId: 'solana' },
];

interface Transaction {
  id: string;
  usd: string;
  btc: string;
  fee: number;
  timestamp: number;
  rate: number;
  asset: string;
}

interface PricePoint {
  time: string;
  price: number;
}

export default function App() {
  const [selectedAsset, setSelectedAsset] = useState<Asset>(ASSETS[0]);
  const [prices, setPrices] = useState<Record<string, { usd: number, change: number }>>({
    bitcoin: { usd: 50000, change: 0 },
    ethereum: { usd: 2500, change: 0 },
    solana: { usd: 100, change: 0 },
  });
  const [priceHistory, setPriceHistory] = useState<PricePoint[]>([]);
  const [isLoadingPrice, setIsLoadingPrice] = useState(true);
  const [usdAmount, setUsdAmount] = useState<string>('');
  const [assetAmount, setAssetAmount] = useState<string>('');
  const [fee, setFee] = useState<number>(0);
  const [isWarning, setIsWarning] = useState<boolean>(false);
  const [history, setHistory] = useState<Transaction[]>([]);
  const [activeTab, setActiveTab] = useState<'convert' | 'history'>('convert');
  const [showAssetSelector, setShowAssetSelector] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredAssets = useMemo(() => 
    ASSETS.filter(a => a.name.toLowerCase().includes(searchQuery.toLowerCase()) || a.symbol.toLowerCase().includes(searchQuery.toLowerCase())),
  [searchQuery]);

  const currentPrice = prices[selectedAsset.priceId].usd;
  const currentChange = prices[selectedAsset.priceId].change;

  const fetchPrices = async () => {
    try {
      const ids = ASSETS.map(a => a.priceId).join(',');
      const response = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true`);
      
      if (!response.ok) throw new Error('Network response was not ok');
      
      const data = await response.json();
      const newPrices: Record<string, { usd: number, change: number }> = {};
      ASSETS.forEach(asset => {
        if (data[asset.priceId]) {
          newPrices[asset.priceId] = {
            usd: data[asset.priceId].usd,
            change: data[asset.priceId].usd_24h_change
          };
        }
      });
      setPrices(newPrices);
    } catch (error) {
      console.warn('Market API unavailable, switching to simulated data:', error);
      // Fallback: Simulate live market movement so the UI stays interactive
      setPrices(prev => {
        const simulated = { ...prev };
        Object.keys(simulated).forEach(key => {
          const current = simulated[key];
          // Add subtle 0.1% random volatility
          const volatility = 1 + (Math.random() * 0.002 - 0.001);
          simulated[key] = {
            usd: current.usd * volatility,
            change: current.change + (Math.random() * 0.2 - 0.1)
          };
        });
        return simulated;
      });
    } finally {
      setIsLoadingPrice(false);
    }
  };

  const fetchHistory = async (assetId: string) => {
    try {
      const response = await fetch(`https://api.coingecko.com/api/v3/coins/${assetId}/market_chart?vs_currency=usd&days=7&interval=daily`);
      const data = await response.json();
      if (data.prices) {
        const formatted = data.prices.map((p: [number, number]) => ({
          time: new Date(p[0]).toLocaleDateString([], { weekday: 'short' }),
          price: p[1]
        }));
        setPriceHistory(formatted);
      }
    } catch (error) {
      console.error('Error fetching history:', error);
      const mockHistory = Array.from({ length: 7 }, (_, i) => ({
        time: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i],
        price: (prices[assetId]?.usd || 1000) * (0.9 + Math.random() * 0.2)
      }));
      setPriceHistory(mockHistory);
    }
  };

  useEffect(() => {
    fetchPrices();
    const interval = setInterval(fetchPrices, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    fetchHistory(selectedAsset.priceId);
  }, [selectedAsset]);

  useEffect(() => {
    const saved = localStorage.getItem('tx_history_v3');
    if (saved) {
      try {
        setHistory(JSON.parse(saved));
      } catch (e) {
        console.error('Failed to parse history', e);
      }
    }
  }, []);

  useEffect(() => {
    localStorage.setItem('tx_history_v3', JSON.stringify(history));
  }, [history]);

  const calculateFee = (usd: number): number => {
    if (usd <= 0) return 0;
    if (usd < FEE_THRESHOLD) return FLAT_FEE;
    return usd * PERCENTAGE_FEE;
  };

  const handleUsdChange = (value: string) => {
    setUsdAmount(value);
    const numericValue = parseFloat(value);
    if (!isNaN(numericValue)) {
      setAssetAmount((numericValue / currentPrice).toFixed(8));
      const currentFee = calculateFee(numericValue);
      setFee(currentFee);
      setIsWarning(numericValue < FLAT_FEE && numericValue > 0);
    } else {
      setAssetAmount('');
      setFee(0);
      setIsWarning(false);
    }
  };

  const handleAssetAmountChange = (value: string) => {
    setAssetAmount(value);
    const numericValue = parseFloat(value);
    if (!isNaN(numericValue)) {
      const usd = numericValue * currentPrice;
      setUsdAmount(usd.toFixed(2));
      const currentFee = calculateFee(usd);
      setFee(currentFee);
      setIsWarning(usd < FLAT_FEE && usd > 0);
    } else {
      setUsdAmount('');
      setFee(0);
      setIsWarning(false);
    }
  };

  const handleConvert = () => {
    if (!usdAmount || isWarning || parseFloat(usdAmount) <= 0) return;

    const newTx: Transaction = {
      id: Math.random().toString(36).substr(2, 9),
      usd: usdAmount,
      btc: assetAmount,
      fee: fee,
      timestamp: Date.now(),
      rate: currentPrice,
      asset: selectedAsset.symbol
    };

    setHistory([newTx, ...history].slice(0, 20));
    setUsdAmount('');
    setAssetAmount('');
    setFee(0);
  };

  const clearHistory = () => setHistory([]);

  return (
    <div className="min-h-screen bg-[#050505] text-zinc-100 flex items-center justify-center p-6 lg:p-16 font-sans selection:bg-emerald-500/30 overflow-x-hidden relative">
      {/* Background Grid */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#8080800a_1px,transparent_1px),linear-gradient(to_bottom,#8080800a_1px,transparent_1px)] bg-[size:44px_44px] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] pointer-events-none" />

      <div className="w-full max-w-4xl space-y-16 relative z-10">
        
        {/* Background Ambient Glows */}
        <div className="absolute -top-[20%] -left-[10%] w-[50%] h-[50%] bg-emerald-500/10 rounded-full blur-[160px] pointer-events-none animate-pulse" />
        <div className="absolute -bottom-[20%] -right-[10%] w-[50%] h-[50%] bg-emerald-500/5 rounded-full blur-[160px] pointer-events-none" />

        {/* Market Intelligence Header */}
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-10"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-6">
              <div className="flex items-center gap-4">
                <div className="px-4 py-1.5 bg-emerald-500/5 border border-emerald-500/20 rounded-full flex items-center gap-2.5 backdrop-blur-md">
                  <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping" />
                  <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-emerald-500">Live Market</span>
                </div>
                <div className="flex items-center gap-2 text-zinc-500">
                  <Globe size={14} className="opacity-50" />
                  <span className="text-[10px] font-bold uppercase tracking-[0.3em]">Global Node</span>
                </div>
              </div>
              <h2 className="text-6xl md:text-7xl font-display font-bold tracking-tighter text-white leading-none">
                <span className="text-gradient">{selectedAsset.name}</span> <span className="text-zinc-800">Protocol</span>
              </h2>
            </div>
            <div className="text-left md:text-right space-y-2">
              <div className="text-5xl font-display font-light tracking-tighter text-white flex items-baseline md:justify-end">
                <span className="text-zinc-600 text-2xl mr-2 font-medium">$</span>
                <span className="text-gradient">{currentPrice.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
              </div>
              <div className={`text-sm font-mono font-medium flex items-center md:justify-end gap-2 ${currentChange >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                <div className={`w-2 h-2 rounded-full ${currentChange >= 0 ? 'bg-emerald-400' : 'bg-red-400'} animate-pulse`} />
                {currentChange >= 0 ? '+' : ''}{currentChange.toFixed(2)}%
              </div>
            </div>
          </div>

          {/* Market Assets Panel */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {ASSETS.map(asset => {
              const price = prices[asset.priceId];
              const isSelected = selectedAsset.id === asset.id;
              return (
                <button
                  key={asset.id}
                  onClick={() => setSelectedAsset(asset)}
                  className={`p-8 rounded-[40px] border transition-all text-left relative overflow-hidden group ${
                    isSelected 
                      ? 'bg-emerald-500/[0.05] border-emerald-500/40 shadow-[0_20px_50px_rgba(16,185,129,0.15)]' 
                      : 'glass glass-hover border-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-6">
                    <div className={`w-12 h-12 ${asset.color} rounded-[20px] flex items-center justify-center text-black font-bold shadow-2xl group-hover:scale-110 group-hover:rotate-3 transition-all duration-500`}>
                      {asset.icon}
                    </div>
                    {isSelected && (
                      <motion.div 
                        layoutId="activeIndicator"
                        className="w-2.5 h-2.5 bg-emerald-500 rounded-full shadow-[0_0_20px_rgba(16,185,129,1)]" 
                      />
                    )}
                  </div>
                  <div className="space-y-2">
                    <p className={`text-sm font-bold tracking-tight transition-colors ${isSelected ? 'text-white' : 'text-zinc-400 group-hover:text-white'}`}>{asset.symbol}</p>
                    <p className="text-[11px] text-zinc-500 font-mono uppercase tracking-widest">${price.usd.toLocaleString()}</p>
                  </div>
                  <div className={`absolute bottom-0 left-0 h-1.5 transition-all duration-700 ease-[0.16,1,0.3,1] ${isSelected ? 'w-full bg-emerald-500' : 'w-0 bg-white/10 group-hover:w-1/3'}`} />
                </button>
              );
            })}
          </div>
        </motion.div>

        {/* Converter Panel */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
          className="relative"
        >
          <div className="glass rounded-[56px] overflow-hidden border-white/[0.05] flex flex-col min-h-[650px] shadow-[0_32px_64px_-16px_rgba(0,0,0,0.5)]">
            {/* Panel Tabs */}
            <div className="flex border-b border-white/[0.03]">
              <button 
                onClick={() => setActiveTab('convert')}
                className={`flex-1 py-8 text-[11px] font-bold uppercase tracking-[0.3em] transition-all relative ${activeTab === 'convert' ? 'text-emerald-500' : 'text-zinc-600 hover:text-zinc-400'}`}
              >
                Converter
                {activeTab === 'convert' && <motion.div layoutId="activeTab" className="absolute bottom-0 left-0 w-full h-1 bg-emerald-500" />}
              </button>
              <button 
                onClick={() => setActiveTab('history')}
                className={`flex-1 py-8 text-[11px] font-bold uppercase tracking-[0.3em] transition-all relative ${activeTab === 'history' ? 'text-emerald-500' : 'text-zinc-600 hover:text-zinc-400'}`}
              >
                History
                {activeTab === 'history' && <motion.div layoutId="activeTab" className="absolute bottom-0 left-0 w-full h-1 bg-emerald-500" />}
              </button>
            </div>

            <div className="p-12 flex-1 flex flex-col">
              <AnimatePresence mode="wait">
                {activeTab === 'convert' ? (
                  <motion.div
                    key="converter"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    className="space-y-10 flex-1 flex flex-col"
                  >
                    {/* Asset Selector */}
                    <div className="relative">
                      <div className="flex items-center gap-3 mb-4 px-3">
                        <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
                        <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-500">Select Protocol</span>
                      </div>
                      <button 
                        onClick={() => setShowAssetSelector(!showAssetSelector)}
                        className="w-full p-8 bg-white/[0.02] rounded-[32px] border border-white/[0.03] flex items-center justify-between hover:bg-white/[0.04] transition-all duration-500 group"
                      >
                        <div className="flex items-center gap-6">
                          <div className={`w-14 h-14 ${selectedAsset.color} rounded-[24px] flex items-center justify-center text-black text-xl font-bold shadow-2xl group-hover:rotate-12 transition-transform duration-500`}>
                            {selectedAsset.icon}
                          </div>
                          <div className="text-left">
                            <p className="text-lg font-bold text-white tracking-tight text-gradient">{selectedAsset.name}</p>
                            <p className="text-[11px] text-zinc-500 font-medium uppercase tracking-[0.2em]">{selectedAsset.symbol} Network</p>
                          </div>
                        </div>
                        <ChevronDown size={20} className={`text-zinc-600 transition-transform duration-500 ${showAssetSelector ? 'rotate-180' : ''}`} />
                      </button>

                      <AnimatePresence>
                        {showAssetSelector && (
                          <motion.div 
                            initial={{ opacity: 0, y: 10, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 10, scale: 0.98 }}
                            className="absolute top-full left-0 w-full mt-4 bg-zinc-900/90 backdrop-blur-3xl border border-white/10 rounded-[40px] shadow-[0_40px_80px_-20px_rgba(0,0,0,0.8)] z-50 overflow-hidden p-3"
                          >
                            <div className="p-4 border-b border-white/[0.03] mb-3">
                              <div className="relative">
                                <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" />
                                <input 
                                  type="text" 
                                  placeholder="Search assets..."
                                  value={searchQuery}
                                  onChange={(e) => setSearchQuery(e.target.value)}
                                  className="w-full bg-white/[0.03] border border-white/[0.05] rounded-2xl py-4 pl-12 pr-6 text-sm outline-none focus:border-emerald-500/30 transition-all"
                                  onClick={(e) => e.stopPropagation()}
                                />
                              </div>
                            </div>
                            <div className="max-h-[300px] overflow-y-auto custom-scrollbar px-1">
                              {filteredAssets.map(asset => (
                                <button
                                  key={asset.id}
                                  onClick={() => {
                                    setSelectedAsset(asset);
                                    setShowAssetSelector(false);
                                    setUsdAmount('');
                                    setAssetAmount('');
                                    setFee(0);
                                  }}
                                  className={`w-full p-5 rounded-[28px] flex items-center justify-between transition-all duration-300 mb-1 ${selectedAsset.id === asset.id ? 'bg-emerald-500/10 text-emerald-500' : 'hover:bg-white/[0.03] text-zinc-400'}`}
                                >
                                  <div className="flex items-center gap-4">
                                    <div className={`w-10 h-10 ${asset.color} rounded-2xl flex items-center justify-center text-black text-sm font-bold`}>
                                      {asset.icon}
                                    </div>
                                    <div className="text-left">
                                      <p className="text-sm font-bold tracking-tight">{asset.name}</p>
                                      <p className="text-[10px] opacity-60 font-mono uppercase tracking-widest">{asset.symbol}</p>
                                    </div>
                                  </div>
                                  {selectedAsset.id === asset.id && <CheckCircle2 size={18} />}
                                </button>
                              ))}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Input Fields */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-10 relative">
                      <div className="space-y-4">
                        <div className="flex justify-between items-center px-4">
                          <label className="text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-500">USD Amount</label>
                          <span className="text-[10px] font-mono text-zinc-700">Protocol Balance: $12,450</span>
                        </div>
                        <div className="relative group">
                          <input
                            type="number"
                            value={usdAmount}
                            onChange={(e) => handleUsdChange(e.target.value)}
                            placeholder="0.00"
                            className={`w-full h-28 pl-10 pr-36 bg-white/[0.01] rounded-[40px] text-2xl md:text-3xl font-display font-light outline-none transition-all duration-700 border-2 ${
                              isWarning 
                                ? 'border-red-500/60 bg-red-500/[0.05] text-red-200' 
                                : 'border-white/[0.03] focus:border-emerald-500/40 focus:bg-white/[0.03] focus:shadow-[0_0_40px_-10px_rgba(16,185,129,0.2)]'
                            }`}
                          />
                          <div className="absolute right-12 top-1/2 -translate-y-1/2 flex items-center gap-4">
                            <div className="w-10 h-10 bg-emerald-500/5 border border-emerald-500/10 rounded-full flex items-center justify-center text-[14px] font-bold text-emerald-500 shadow-inner group-focus-within:scale-110 transition-transform duration-500">$</div>
                            <span className="text-sm font-bold tracking-[0.2em] text-zinc-500">USD</span>
                          </div>
                        </div>
                      </div>

                      <div className="hidden md:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20">
                        <div className="w-14 h-14 bg-[#0a0a0a] border border-white/[0.05] rounded-[24px] flex items-center justify-center text-zinc-600 shadow-[0_20px_40px_rgba(0,0,0,0.8)] rotate-45 group hover:rotate-[225deg] transition-all duration-1000 cursor-pointer">
                          <ArrowRightLeft size={22} className="-rotate-45 group-hover:text-emerald-500 transition-colors" />
                        </div>
                      </div>

                      <div className="space-y-4">
                        <div className="flex justify-between items-center px-4">
                          <label className="text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-500">{selectedAsset.symbol} Amount</label>
                        </div>
                        <div className="relative group">
                          <input
                            type="number"
                            value={assetAmount}
                            onChange={(e) => handleAssetAmountChange(e.target.value)}
                            placeholder="0.00000000"
                            className="w-full h-28 pl-10 pr-36 bg-white/[0.01] rounded-[40px] text-2xl md:text-3xl font-display font-light outline-none transition-all duration-700 border-2 border-white/[0.03] focus:border-emerald-500/40 focus:bg-white/[0.03] focus:shadow-[0_0_40px_-10px_rgba(16,185,129,0.2)]"
                          />
                          <div className="absolute right-12 top-1/2 -translate-y-1/2 flex items-center gap-4">
                            <div className={`w-10 h-10 ${selectedAsset.color.replace('bg-', 'bg-')}/5 border border-${selectedAsset.color.replace('bg-', '')}/10 rounded-full flex items-center justify-center text-[14px] font-bold text-${selectedAsset.color.replace('bg-', '')} shadow-inner group-focus-within:scale-110 transition-transform duration-500`}>
                              {selectedAsset.icon}
                            </div>
                            <span className="text-sm font-bold tracking-[0.2em] text-zinc-500">{selectedAsset.symbol}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Dynamic Fee & Warning */}
                    <div className="space-y-8 mt-auto">
                      <div className="flex justify-between items-center px-10 py-7 bg-white/[0.01] rounded-[40px] border border-white/[0.03]">
                        <div className="flex items-center gap-5 text-zinc-400">
                          <div className="w-12 h-12 rounded-2xl bg-white/[0.02] flex items-center justify-center border border-white/[0.05]">
                            <Info size={18} className="text-emerald-500" />
                          </div>
                          <div className="space-y-1">
                            <p className="text-[11px] font-bold uppercase tracking-[0.3em] text-zinc-500 leading-none">Network Fee</p>
                            <p className="text-[10px] text-zinc-700 font-medium uppercase tracking-widest">Bracketed Calculation</p>
                          </div>
                        </div>
                        <div className="text-right flex items-baseline gap-2">
                          <span className="text-zinc-500 text-sm font-bold uppercase tracking-widest">Fee:</span>
                          <span className={`text-2xl font-mono font-medium tracking-tighter ${fee > 0 ? 'text-white' : 'text-zinc-800'}`}>
                            <span className="text-zinc-600 text-lg mr-1">$</span>
                            <span className={fee > 0 ? 'text-gradient' : ''}>{fee.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                          </span>
                        </div>
                      </div>

                      <AnimatePresence>
                        {isWarning && (
                          <motion.div 
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 10 }}
                            className="flex items-start gap-6 p-8 bg-red-500/[0.05] border border-red-500/30 rounded-[40px]"
                          >
                            <div className="w-10 h-10 rounded-2xl bg-red-500/20 flex items-center justify-center shrink-0">
                              <AlertCircle size={20} className="text-red-500" />
                            </div>
                            <div className="space-y-2">
                              <p className="text-xs font-bold text-red-400 uppercase tracking-[0.3em]">Insufficient Funds</p>
                              <p className="text-[12px] text-red-100 leading-relaxed font-medium">
                                You can't afford this transaction. The amount is less than the <span className="text-red-400 font-bold">$10.00</span> flat network fee.
                              </p>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <button
                        onClick={handleConvert}
                        disabled={!usdAmount || isWarning || parseFloat(usdAmount) <= 0}
                        className="w-full h-24 bg-emerald-500 hover:bg-emerald-400 disabled:bg-zinc-900 disabled:text-zinc-800 disabled:border-white/[0.02] text-black font-display font-bold text-xl rounded-[40px] transition-all duration-500 active:scale-[0.98] flex items-center justify-center gap-4 shadow-[0_24px_48px_rgba(16,185,129,0.25)] group relative overflow-hidden"
                      >
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000" />
                        <Zap size={24} className="group-hover:scale-125 transition-transform duration-500" />
                        <span className="tracking-tight">Execute Protocol</span>
                      </button>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="history"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    className="space-y-8 flex-1 flex flex-col"
                  >
                    <div className="flex justify-between items-center px-4">
                      <div className="space-y-2">
                        <h2 className="text-sm font-bold uppercase tracking-[0.3em] text-zinc-500 leading-none">Ledger</h2>
                        <p className="text-[10px] text-zinc-700 font-medium uppercase tracking-widest">Recent Protocol Executions</p>
                      </div>
                      {history.length > 0 && (
                        <button 
                          onClick={clearHistory}
                          className="px-6 py-3 bg-white/[0.02] border border-white/[0.05] rounded-2xl text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500 hover:text-red-400 hover:bg-red-500/10 transition-all duration-500 flex items-center gap-3"
                        >
                          <Trash2 size={14} />
                          Purge
                        </button>
                      )}
                    </div>

                    <div className="space-y-5 max-h-[550px] overflow-y-auto pr-4 custom-scrollbar flex-1">
                      {history.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-40 text-zinc-800">
                          <div className="w-24 h-24 bg-white/[0.01] rounded-full flex items-center justify-center mb-8 border border-white/[0.02]">
                            <Clock size={40} className="opacity-10" />
                          </div>
                          <p className="text-xs font-bold uppercase tracking-[0.4em] opacity-20">No records found</p>
                        </div>
                      ) : (
                        history.map((tx) => (
                          <motion.div 
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            key={tx.id}
                            className="p-8 bg-white/[0.01] rounded-[40px] border border-white/[0.03] flex justify-between items-center group hover:bg-white/[0.02] hover:border-white/[0.08] transition-all duration-700 ease-[0.16,1,0.3,1]"
                          >
                            <div className="space-y-4">
                              <div className="flex items-center gap-5">
                                <span className="text-2xl font-display font-bold text-white tracking-tight text-gradient">${parseFloat(tx.usd).toLocaleString()}</span>
                                <ArrowRightLeft size={14} className="text-zinc-800 group-hover:text-zinc-600 transition-colors" />
                                <span className="text-2xl font-display font-bold text-emerald-400 tracking-tight group-hover:text-emerald-300 transition-colors">{tx.btc} {tx.asset}</span>
                              </div>
                              <div className="flex items-center gap-4">
                                <div className="px-3 py-1 bg-white/[0.02] rounded-lg text-[9px] font-mono text-zinc-600 uppercase tracking-widest border border-white/[0.03]">Fee: ${tx.fee.toFixed(2)}</div>
                                <div className="px-3 py-1 bg-white/[0.02] rounded-lg text-[9px] font-mono text-zinc-600 uppercase tracking-widest border border-white/[0.03]">Rate: ${tx.rate.toLocaleString()}</div>
                                <div className="text-[10px] font-mono text-zinc-700 uppercase tracking-[0.2em] font-bold">{new Date(tx.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                              </div>
                            </div>
                            <div className="w-14 h-14 rounded-[20px] bg-emerald-500/[0.03] flex items-center justify-center text-emerald-500 border border-emerald-500/10 group-hover:scale-110 transition-transform duration-500">
                              <CheckCircle2 size={24} />
                            </div>
                          </motion.div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.div>

        {/* Price Chart & Stats */}
        <motion.div 
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
          className="space-y-10"
        >
          {/* Advanced Chart Card */}
          <div className="glass rounded-[56px] p-12 relative overflow-hidden group shadow-[0_32px_64px_-16px_rgba(0,0,0,0.5)]">
            <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-transparent via-emerald-500/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-1000" />
            
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-12">
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-[0.3em] text-zinc-500 flex items-center gap-3">
                  <Activity size={16} className="text-emerald-500 animate-pulse" />
                  <span className="text-gradient">Performance Index</span>
                </h3>
                <p className="text-[11px] text-zinc-700 font-medium uppercase tracking-widest">7-Day Aggregate Valuation</p>
              </div>
              <div className="flex bg-white/[0.02] p-1.5 rounded-[20px] border border-white/[0.05] backdrop-blur-md self-start shadow-inner">
                {['1D', '7D', '1M'].map(t => (
                  <button key={t} className={`px-6 py-2.5 rounded-[14px] text-[10px] font-bold tracking-[0.2em] transition-all duration-700 ease-[0.16,1,0.3,1] ${t === '7D' ? 'bg-emerald-500 text-black shadow-[0_10px_20px_rgba(16,185,129,0.3)]' : 'text-zinc-600 hover:text-zinc-300 hover:bg-white/[0.03]'}`}>
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="w-full h-[350px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={priceHistory}>
                  <defs>
                    <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={selectedAsset.id === 'btc' ? '#f59e0b' : selectedAsset.id === 'eth' ? '#3b82f6' : '#a855f7'} stopOpacity={0.25}/>
                      <stop offset="100%" stopColor={selectedAsset.id === 'btc' ? '#f59e0b' : selectedAsset.id === 'eth' ? '#3b82f6' : '#a855f7'} stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="8 8" stroke="#ffffff03" vertical={false} />
                  <XAxis 
                    dataKey="time" 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fill: '#3f3f46', fontSize: 10, fontWeight: 700, letterSpacing: '0.2em' }}
                    dy={20}
                  />
                  <YAxis hide domain={['auto', 'auto']} />
                  <Tooltip 
                    cursor={{ stroke: '#10b981', strokeWidth: 1.5, strokeDasharray: '6 6' }}
                    contentStyle={{ 
                      backgroundColor: 'rgba(9, 9, 11, 0.95)', 
                      backdropFilter: 'blur(24px)',
                      border: '1px solid rgba(255,255,255,0.08)',
                      borderRadius: '24px',
                      padding: '16px 20px',
                      boxShadow: '0 20px 50px rgba(0,0,0,0.8)'
                    }}
                    itemStyle={{ color: '#10b981', fontWeight: 800, fontSize: '14px', textTransform: 'uppercase' }}
                    labelStyle={{ color: '#71717a', fontSize: '10px', marginBottom: '6px', textTransform: 'uppercase', fontWeight: 800, letterSpacing: '0.2em' }}
                  />
                  <Area 
                    type="monotone" 
                    dataKey="price" 
                    stroke={selectedAsset.id === 'btc' ? '#f59e0b' : selectedAsset.id === 'eth' ? '#3b82f6' : '#a855f7'} 
                    strokeWidth={3}
                    fillOpacity={1} 
                    fill="url(#chartGradient)" 
                    animationDuration={3000}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Protocol Stats */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              { label: 'Volatility', value: 'Low', icon: ShieldCheck, color: 'text-emerald-500', glow: 'shadow-emerald-500/20' },
              { label: 'Network Load', value: 'Normal', icon: Activity, color: 'text-blue-400', glow: 'shadow-blue-400/20' },
              { label: 'Security', value: 'Encrypted', icon: Zap, color: 'text-orange-400', glow: 'shadow-orange-400/20' }
            ].map((stat, i) => (
              <div key={i} className="glass glass-hover rounded-[40px] p-8 group shadow-[0_20px_40px_-10px_rgba(0,0,0,0.3)] overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-white/[0.01] rounded-full -mr-16 -mt-16 blur-2xl group-hover:bg-white/[0.03] transition-all duration-700" />
                <div className="flex items-center gap-4 mb-5 relative z-10">
                  <div className={`p-3 rounded-2xl bg-white/[0.02] border border-white/[0.05] ${stat.color} group-hover:scale-110 group-hover:rotate-6 transition-all duration-700 shadow-lg ${stat.glow}`}>
                    <stat.icon size={18} />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-600 group-hover:text-zinc-400 transition-colors">{stat.label}</span>
                </div>
                <div className="text-2xl font-display font-bold text-white group-hover:text-emerald-400 transition-all duration-700 tracking-tight relative z-10">
                  <span className="text-gradient group-hover:from-emerald-400 group-hover:to-emerald-600">{stat.value}</span>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>

      {/* Global Styles */}
      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes spin-slow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .animate-spin-slow {
          animation: spin-slow 8s linear infinite;
        }
      `}} />
    </div>
  );
}
