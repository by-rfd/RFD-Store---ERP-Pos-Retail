import { BarChart3, Eye, EyeOff, KeyRound, Layers, ShieldCheck, ShoppingCart, UserPlus, User } from 'lucide-react';
import { useState } from 'react';

interface LoginViewProps {
  onLogin: (params: {
    mode: 'login' | 'register';
    username: string;
    password: string;
    storeName?: string;
  }) => Promise<void>;
  loading: boolean;
  error: string;
}

export function LoginView({ onLogin, loading, error }: LoginViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [storeName, setStoreName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    const cleanUser = username.trim();
    if (!cleanUser) {
      setLocalError('Username atau email wajib diisi.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password minimal 6 karakter.');
      return;
    }
    if (mode === 'register' && password !== confirmPassword) {
      setLocalError('Konfirmasi password tidak cocok.');
      return;
    }
    await onLogin({
      mode,
      username: cleanUser,
      password,
      storeName: storeName.trim(),
    });
  };

  const displayError = localError || error;

  return (
    <div className="min-h-screen bg-[#F6F7F9] flex flex-col lg:flex-row">
      <div className="flex-1 flex flex-col justify-between p-8 lg:p-14 bg-white border-b lg:border-b-0 lg:border-r border-slate-200">
        <div className="flex items-center gap-3">
          <img
            src="/assets/aistudio/RFD_STORE_PINK_TP_44ea8871.png"
            alt="RFD Store"
            className="h-9 w-auto object-contain"
          />
          <span className="h-5 w-px bg-slate-200" />
          <span className="font-display text-sm font-bold tracking-tight text-[#126AB2]">
            RFD <span className="text-[#EC248C]">Retail</span>
          </span>
        </div>

        <div className="max-w-md w-full py-10 lg:py-0">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#126AB2] mb-2">
            <span className="w-2 h-2 rounded-full bg-[#EC248C]" />
            Aplikasi Kasir · Inventaris · Pembukuan Toko
          </p>
          <h1
            className="text-2xl lg:text-3xl font-bold text-slate-900 leading-tight mb-3"
            style={{ textWrap: 'balance' }}
          >
            {mode === 'login' ? 'Masuk ke Sistem Toko Anda' : 'Daftarkan Akun Toko Baru'}
          </h1>
          <p className="text-sm leading-relaxed text-slate-600 mb-6">
            Kelola kasir POS, stok multi-satuan, akuntansi, dan laporan keuangan A4 dengan aman.
          </p>

          <div className="inline-flex bg-slate-100 p-1 rounded-lg mb-5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setLocalError('');
              }}
              className={`px-3.5 py-1.5 rounded-md transition-colors ${
                mode === 'login' ? 'bg-white text-[#126AB2] shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Masuk User
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setLocalError('');
              }}
              className={`px-3.5 py-1.5 rounded-md transition-colors ${
                mode === 'register' ? 'bg-white text-[#126AB2] shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Daftar Toko Baru
            </button>
          </div>

          {displayError && (
            <div className="mb-4 p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 font-medium">
              {displayError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Toko</label>
                <input
                  type="text"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="Contoh: RFD Store Pusat"
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#126AB2] focus:ring-2 focus:ring-[#126AB2]/15"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Username</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username (mis. admin / kasir1)"
                  className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#126AB2] focus:ring-2 focus:ring-[#126AB2]/15"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full h-10 pl-9 pr-10 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#126AB2] focus:ring-2 focus:ring-[#126AB2]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                  aria-label="Tampilkan password"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ulangi Password</label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ketik ulang password"
                    className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#126AB2] focus:ring-2 focus:ring-[#126AB2]/15"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-10 inline-flex items-center justify-center gap-2 px-6 text-sm font-semibold text-white bg-[#126AB2] rounded-lg hover:bg-[#0E5590] disabled:opacity-60 transition-colors"
            >
              {mode === 'register' ? <UserPlus className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
              {loading
                ? 'Memproses akun...'
                : mode === 'register'
                ? 'Buat Akun & Masuk'
                : 'Masuk dengan Username'}
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-8 pt-6 border-t border-slate-200">
            <div className="flex items-start gap-3">
              <ShoppingCart className="w-4 h-4 text-[#126AB2] mt-0.5 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-slate-900">Kasir &amp; Struk Cepat</div>
                <div className="text-[11px] text-slate-500">Barcode, harga grosir, diskon, QRIS, WhatsApp</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Layers className="w-4 h-4 text-[#126AB2] mt-0.5 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-slate-900">Stok Multi-Satuan</div>
                <div className="text-[11px] text-slate-500">Konversi Pcs ke Dus, opname &amp; peringatan habis</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <BarChart3 className="w-4 h-4 text-[#126AB2] mt-0.5 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-slate-900">Laporan A4 Lengkap</div>
                <div className="text-[11px] text-slate-500">Laba kotor, kas, persediaan, neraca &amp; PDF A4</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-[#126AB2] mt-0.5 shrink-0" />
              <div>
                <div className="text-xs font-semibold text-slate-900">Multi-User &amp; Akses</div>
                <div className="text-[11px] text-slate-500">Kelola user kasir, gudang, admin &amp; hak menu</div>
              </div>
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-500">
          RFD Retail · Sistem Kasir &amp; Pembukuan RFD Store
        </div>
      </div>

      <div className="lg:w-[48%] relative min-h-[260px] lg:min-h-screen bg-slate-900 overflow-hidden">
        <img
          src="/src/assets/images/login_retail_counter_1798224126445.jpg"
          alt="Meja kasir minimarket modern menggunakan sistem POS dan pemindai barcode"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent" />
        <div className="absolute bottom-8 left-8 right-8 text-white">
          <div className="text-sm font-semibold mb-1">Pantau seluruh cabang secara real-time</div>
          <p className="text-xs text-slate-200 max-w-md leading-relaxed">
            Akses dashboard penjualan, hutang-piutang pelanggan, nilai aset stok, serta tutup kasir
            harian langsung dari browser komputer maupun ponsel.
          </p>
        </div>
      </div>
    </div>
  );
}
