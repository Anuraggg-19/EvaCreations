'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { UserRound, ArrowRight } from 'lucide-react';
import { money } from '@/lib/format';
import type { Money } from '@/lib/types';

type Customer = {
  displayName: string;
  emailAddress: {emailAddress: string} | null;
  addresses: {nodes: {id: string; formatted: string[]}[]; pageInfo: {hasNextPage: boolean}};
  orders: {
    nodes: {id: string; name: string; processedAt: string; financialStatus: string; fulfillmentStatus: string; statusPageUrl: string; totalPrice: Money}[];
    pageInfo: {hasNextPage: boolean; endCursor: string};
  };
};

const notices: Record<string, string> = {
  error: 'Sign-in could not be completed. Please try again.',
  cancelled: 'Sign-in was cancelled. You can try again or continue shopping.',
  unavailable: 'Sign-in is temporarily unavailable. You can still browse the collection.',
};

export function Account({configured, status}: {configured: boolean; status?: string}) {
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(configured);
  const [error, setError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const notice = status && Object.hasOwn(notices, status) ? notices[status] : undefined;

  useEffect(() => {
    if (!configured) return;
    // Recheck private data after another tab may have signed out or changed accounts.
    const refresh = () => { if (document.visibilityState === 'visible') setAttempt(value => value + 1); };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [configured]);

  useEffect(() => {
    if (!configured) { setLoading(false); return; }
    const controller = new AbortController();
    setLoading(true); setError('');
    void (async () => {
      try {
        const response = await fetch('/api/account', {cache: 'no-store', signal: controller.signal});
        const data = await response.json();
        if (response.status === 401) setCustomer(null);
        if (!response.ok) throw new Error(data.error || 'Your account could not be loaded.');
        setCustomer(data.customer || null);
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Your account could not be loaded.');
      } finally { if (!controller.signal.aborted) setLoading(false); }
    })();
    return () => controller.abort();
  }, [configured, attempt]);

  async function moreOrders() {
    if (!customer || loading) return;
    setLoading(true); setError('');
    try {
      const response = await fetch('/api/account?after=' + encodeURIComponent(customer.orders.pageInfo.endCursor), {cache: 'no-store'});
      const data = await response.json();
      if (response.status === 401) setCustomer(null);
      if (!response.ok || !data.customer) throw new Error(data.error || 'Please sign in again.');
      setCustomer(old => old ? {...data.customer, orders: {...data.customer.orders, nodes: [...old.orders.nodes, ...data.customer.orders.nodes]}} : null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'More orders could not be loaded.'); }
    finally { setLoading(false); }
  }

  async function signOut() {
    setSigningOut(true); setError('');
    try {
      const response = await fetch('/api/account/logout', {method: 'POST', headers: {Accept: 'application/json'}});
      const data = await response.json();
      if (!response.ok || !data.url) throw new Error(data.error || 'Sign-out could not be completed. Please retry.');
      // Redis revocation and cookie removal finish before navigating to Shopify logout.
      setCustomer(null);
      window.location.assign(data.url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign-out could not be completed. Please retry.');
      setSigningOut(false);
    }
  }

  const errorMessage = error && <div role="alert" className="error-note"><p>{error}</p><button className="text-link" disabled={loading || signingOut} onClick={() => setAttempt(value => value + 1)}>Retry account</button></div>;
  if (loading && !customer) return <div className="empty-state"><p role="status">Opening your account…</p><Link className="text-link" href="/collections/all">Continue shopping <ArrowRight size={16}/></Link></div>;
  if (customer) return <>
    {errorMessage}
    <p className="eyebrow">Your EVA account</p>
    <h1>Hello, {customer.displayName || 'there'}.</h1>
    <p>{customer.emailAddress?.emailAddress}</p>
    <section className="account-block">
      <h2>Your orders</h2>
      <div className="account-orders">{customer.orders.nodes.length ? customer.orders.nodes.map(order => <article key={order.id}>
        <div><a className="text-link" href={order.statusPageUrl}>{order.name} <ArrowRight size={13}/></a>
          <p>{new Date(order.processedAt).toLocaleDateString('en-IN')}</p>
          <p>{order.financialStatus.replaceAll('_', ' ')} · {order.fulfillmentStatus.replaceAll('_', ' ')}</p>
        </div><span className="line-price">{money(order.totalPrice)}</span>
      </article>) : <p>No orders yet. Your orders will appear here after you make a purchase.</p>}</div>
      {customer.orders.pageInfo.hasNextPage && <button disabled={loading || signingOut} className="button outline" onClick={() => void moreOrders()}>{loading ? 'Loading…' : 'More orders'}</button>}
    </section>
    <section className="account-block">
      <h2>Saved addresses</h2>
      <div className="account-addresses">{customer.addresses.nodes.map(address => <address key={address.id}>{address.formatted.map((line, index) => <div key={index}>{line}</div>)}</address>)}</div>
      {!customer.addresses.nodes.length && <p>No saved addresses.</p>}
      {customer.addresses.pageInfo.hasNextPage && <p>Showing your first 20 addresses.</p>}
    </section>
    <div className="account-actions"><Link className="button outline" href="/collections/all">Continue shopping <ArrowRight size={16}/></Link><button disabled={signingOut || loading} className="text-link" onClick={() => void signOut()}>{signingOut ? 'Signing out…' : 'Sign out'}</button></div>
  </>;

  return <div className="empty-state">
    <UserRound size={40} strokeWidth={1}/><h1>Your little corner of EVA.</h1>
    {notice && <p role="status">{notice}</p>}{errorMessage}
    <p>{configured ? 'View your orders and saved addresses with a secure email sign-in.' : 'Customer sign-in is not available yet. You can still explore the collection and save your favourites.'}</p>
    {configured && <p>New to EVA? Your first sign-in creates your account. No password needed.</p>}
    <div className="account-actions">
      {configured && <a className="button" href="/api/account/login">Sign in / Create account <ArrowRight size={16}/></a>}
      <Link className="button outline" href="/collections/all">Continue shopping <ArrowRight size={16}/></Link>
    </div>
    <p className="account-optional">An account is optional. You can shop as a guest.</p>
  </div>;
}
