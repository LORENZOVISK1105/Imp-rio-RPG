'use client';
import { useState, type FormEvent, type ReactNode } from 'react';
import { authMessage, useAuth } from '@/lib/auth';
import { Logo } from './ui';

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
const Field = ({ icon, children }: { icon: string; children: ReactNode }) => <div className="relative"><span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"><Icon d={icon} /></span>{children}</div>;
const GoogleG = () => <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden><path fill="#4285F4" d="M23 12.3c0-.8-.1-1.5-.2-2.2H12v4.2h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.4z" /><path fill="#34A853" d="M12 23c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.3 1.1-3.9 1.1-3 0-5.5-2-6.4-4.7H1.8v3A11.5 11.5 0 0 0 12 23z" /><path fill="#FBBC05" d="M5.6 13.7a6.9 6.9 0 0 1 0-4.4v-3H1.8a11.5 11.5 0 0 0 0 10.4l3.8-3z" /><path fill="#EA4335" d="M12 5.4c1.7 0 3.2.6 4.4 1.7l3.3-3.3A11.5 11.5 0 0 0 1.8 6.3l3.8 3C6.5 6.6 9 5.4 12 5.4z" /></svg>;

/** força da senha: comprimento + variedade (só orienta; quem decide é o Firebase, que exige ≥ 6) */
const strength = (p: string) => { let s = 0; if (p.length >= 6) s++; if (p.length >= 10) s++; if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++; if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) s++; return s; };

/**
 * Tela de entrada: logo da Justiça Eleitoral, entrar/criar conta com e-mail e senha ou com Google, recuperar senha.
 * Design thinking: duas colunas — a esquerda vende a experiência (urna, apuração ao vivo, sigilo); a direita é um cartão de vidro com
 * abas "Entrar / Criar conta". Erros aparecem EMBAIXO do campo certo, em português claro, e o botão mostra progresso.
 */
export function LoginScreen() {
  const { loginGoogle, loginEmail, signUp, resetPassword } = useAuth();
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>('in'), [name, setName] = useState(''), [email, setEmail] = useState(''), [pass, setPass] = useState(''), [pass2, setPass2] = useState('');
  const [show, setShow] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [ok, setOk] = useState('');
  const st = strength(pass);

  const run = async (fn: () => Promise<void>) => { setErr(''); setOk(''); setBusy(true); try { await fn(); } catch (e) { setErr(authMessage(e)); } finally { setBusy(false); } };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === 'up') {
      if (name.trim().length < 2) return setErr('Digite seu nome (é ele que aparece na lista de eleitores).');
      if (pass !== pass2) return setErr('As senhas não são iguais.');
    }
    void run(async () => {
      if (mode === 'in') await loginEmail(email, pass);
      else if (mode === 'up') await signUp(name, email, pass);
      else { await resetPassword(email); setOk('Enviamos um link para redefinir a senha. Confira também o spam.'); }
    });
  };
  const input = 'input w-full !pl-10';

  return (
    <main className="stage relative grid min-h-screen overflow-hidden lg:grid-cols-[1.1fr_1fr]">
      <i className="pointer-events-none absolute -left-32 top-1/4 h-96 w-96 rounded-full bg-sky-500/15 blur-3xl" /><i className="pointer-events-none absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-emerald-400/10 blur-3xl" />
      <section className="relative z-10 flex flex-col justify-center gap-8 p-8 lg:p-16">
        <Logo size={132} />
        <div>
          <p className="eyebrow text-sky-300">Justiça Eleitoral · Voto impresso</p>
          <h1 className="mt-3 max-w-xl text-4xl font-extrabold leading-[1.06] tracking-tight lg:text-6xl">Da cédula à apuração, <span className="bg-gradient-to-r from-sky-300 via-blue-400 to-emerald-300 bg-clip-text text-transparent">sem pressa</span>.</h1>
          <p className="mt-4 max-w-lg text-base text-slate-400">Registre a sua candidatura, faça campanha, vote em cédula de papel e acompanhe a contagem no ritmo lento e tenso das eleições dos EUA. Quem vence assume o Gabinete.</p>
        </div>
        <ul className="grid max-w-xl gap-3 text-sm text-slate-300 sm:grid-cols-2">
          {['Cédula impressa: marque, confira e deposite na urna', 'Contagem precinct por precinct, sem hora para acabar', 'Perfil com foto para disputar a eleição', 'Voto secreto: ninguém liga você ao seu voto'].map((t) => <li key={t} className="flex items-start gap-2"><i className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-300" />{t}</li>)}
        </ul>
      </section>

      <section className="relative z-10 grid place-items-center p-6">
        <div className="glass w-full max-w-md space-y-5 p-7 sm:p-8">
          {mode !== 'reset' ? (
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/30 p-1 text-sm font-semibold" role="tablist">
              {([['in', 'Entrar'], ['up', 'Criar conta']] as const).map(([m, l]) => <button key={m} role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setErr(''); setOk(''); }} className={`rounded-lg py-2 transition ${mode === m ? 'bg-white text-slate-900 shadow' : 'text-slate-400 hover:text-slate-200'}`}>{l}</button>)}
            </div>
          ) : <div><h2 className="text-xl font-bold">Recuperar senha</h2><p className="mt-1 text-sm text-slate-400">Digite o e-mail da sua conta e enviaremos um link.</p></div>}

          {mode !== 'reset' && (
            <>
              <button onClick={() => run(loginGoogle)} disabled={busy} className="btn w-full bg-white text-slate-900 hover:bg-slate-200"><GoogleG />{mode === 'in' ? 'Entrar com Google' : 'Criar conta com Google'}</button>
              <div className="flex items-center gap-3 text-[11px] uppercase tracking-widest text-slate-500"><i className="h-px flex-1 bg-white/10" />ou com e-mail<i className="h-px flex-1 bg-white/10" /></div>
            </>
          )}

          <form onSubmit={submit} className="space-y-3.5" noValidate>
            {mode === 'up' && <Field icon="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0"><input className={input} placeholder="Seu nome" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" aria-label="Nome" /></Field>}
            <Field icon="M4 6h16v12H4zM4 7l8 6 8-6"><input className={input} type="email" placeholder="seu@email.com" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" aria-label="E-mail" /></Field>
            {mode !== 'reset' && (
              <div className="space-y-2">
                <Field icon="M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3">
                  <input className={`${input} !pr-16`} type={show ? 'text' : 'password'} placeholder="Senha" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} aria-label="Senha" />
                  <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 hover:text-slate-200">{show ? 'ocultar' : 'mostrar'}</button>
                </Field>
                {mode === 'up' && pass && <div className="flex items-center gap-2 px-1"><div className="flex flex-1 gap-1">{[1, 2, 3, 4].map((i) => <i key={i} className={`h-1 flex-1 rounded-full transition ${i <= st ? ['', 'bg-red-400', 'bg-amber-300', 'bg-lime-300', 'bg-emerald-400'][st] : 'bg-white/10'}`} />)}</div><span className="font-mono text-[10px] text-slate-400">{['', 'fraca', 'razoável', 'boa', 'forte'][st]}</span></div>}
              </div>
            )}
            {mode === 'up' && <Field icon="M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3"><input className={input} type={show ? 'text' : 'password'} placeholder="Repita a senha" value={pass2} onChange={(e) => setPass2(e.target.value)} autoComplete="new-password" aria-label="Repita a senha" /></Field>}
            {err && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{err}</p>}
            {ok && <p role="status" className="rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-sm text-emerald-200">{ok}</p>}
            <button type="submit" disabled={busy} className="btn-primary w-full">{busy ? <><i className="h-4 w-4 animate-spin rounded-full border-2 border-slate-900/30 border-t-slate-900" />Aguarde…</> : mode === 'in' ? 'Entrar' : mode === 'up' ? 'Criar minha conta' : 'Enviar link de recuperação'}</button>
          </form>

          <div className="flex items-center justify-between text-xs text-slate-400">
            {mode === 'reset' ? <button onClick={() => { setMode('in'); setErr(''); setOk(''); }} className="hover:text-slate-200">← Voltar para entrar</button>
              : mode === 'in' ? <button onClick={() => { setMode('reset'); setErr(''); setOk(''); }} className="hover:text-slate-200">Esqueci minha senha</button> : <span>Você receberá um e-mail de confirmação.</span>}
            <span className="font-mono text-slate-600">1 conta = 1 voto</span>
          </div>
        </div>
      </section>
    </main>
  );
}

/** Conta de e-mail criada, mas ainda não confirmada: o voto só vale com e-mail confirmado (evita contas descartáveis votando várias vezes). */
export function VerifyScreen() {
  const { user, resendVerification, refreshUser, logout } = useAuth();
  const [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  const act = async (fn: () => Promise<void>, done: string) => { setBusy(true); setMsg(''); try { await fn(); setMsg(done); } catch (e) { setMsg(authMessage(e)); } finally { setBusy(false); } };
  return (
    <main className="stage grid min-h-screen place-items-center p-6">
      <div className="glass relative z-10 w-full max-w-md space-y-5 p-8 text-center">
        <Logo size={88} className="mx-auto" />
        <div><h1 className="text-xl font-bold">Confirme seu e-mail</h1><p className="mt-2 text-sm leading-relaxed text-slate-400">Enviamos um link de confirmação para <b className="text-slate-200">{user?.email}</b>. Abra o e-mail (confira o spam) e clique no link. Depois volte aqui.</p></div>
        <div className="space-y-2">
          <button disabled={busy} onClick={() => act(refreshUser, 'Ainda não confirmado? Clique no link do e-mail e tente de novo.')} className="btn-primary w-full">Já confirmei</button>
          <button disabled={busy} onClick={() => act(resendVerification, 'Enviamos outro e-mail.')} className="btn-ghost w-full">Reenviar e-mail</button>
          <button onClick={logout} className="w-full py-1 text-xs text-slate-500 hover:text-slate-300">Sair e usar outra conta</button>
        </div>
        {msg && <p role="status" className="text-sm text-sky-300">{msg}</p>}
      </div>
    </main>
  );
}
