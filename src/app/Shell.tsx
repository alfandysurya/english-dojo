import { useEffect, useState, type ComponentProps } from 'react';
import { Link, Outlet, ScrollRestoration, useLocation } from 'react-router-dom';
import { AppShell, EmptyState, type NavItem } from '../ui';
import { ButtonTo, Logo } from './pieces';
import { UpdateBetweenSessions } from './update';
import { useStudy } from './study';

// Outside the component, so links are not rebuilt on every change.
const NavLink = ({ href, ...rest }: ComponentProps<'a'>) => <Link to={href ?? '/'} {...rest} />;
const logo = <Logo />;

/** On phones the bar shrinks to its icons while you scroll down, and grows back when you scroll up or reach the top. */
function useCompactBar(): boolean {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const STEP = 6, TOP = 40;
    // Kept inside the page, so the bounce at either end of an iPhone page doesn't count as scrolling back.
    const at = () => Math.max(0, Math.min(scrollY, document.documentElement.scrollHeight - innerHeight));
    let last = at();
    const follow = () => {
      const y = at();
      if (y >= TOP && Math.abs(y - last) <= STEP) return;
      setCompact(y >= TOP && y > last);
      last = y;
    };
    addEventListener('scroll', follow, { passive: true });
    return () => removeEventListener('scroll', follow);
  }, []);
  return compact;
}

export function Shell() {
  const compact = useCompactBar();
  const { pathname } = useLocation();
  const { due } = useStudy();
  const items: NavItem[] = [
    { id: 'home', label: 'Home', icon: 'home', href: '/' },
    { id: 'learn', label: 'Learn', icon: 'book', href: '/learn' },
    { id: 'review', label: 'Review', icon: 'repeat', href: '/review', count: due.length },
    { id: 'settings', label: 'Settings', icon: 'sliders', href: '/settings' },
  ];
  const section = pathname.split('/')[1] || 'home';
  const current = section === 'item' ? 'review' : section;
  return (
    <div className="ed-shell" data-compact={compact || undefined}><AppShell brand="English Dojo" logo={logo} items={items} current={current} link={NavLink}>
      <div className="ui-stack ui-enter" key={pathname}><Outlet /></div>
      <ScrollRestoration />
      <UpdateBetweenSessions />
    </AppShell></div>
  );
}

export const NotFound = () => (
  <EmptyState icon="search" title="This page does not exist" action={<ButtonTo to="/">Go to Home</ButtonTo>} />
);
