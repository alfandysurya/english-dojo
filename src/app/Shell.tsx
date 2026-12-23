import type { ComponentProps } from 'react';
import { Link, Outlet, ScrollRestoration, useLocation } from 'react-router-dom';
import { AppShell, EmptyState, type NavItem } from '../ui';
import { ButtonTo, Logo } from './pieces';
import { UpdateBetweenSessions } from './update';
import { useStudy } from './study';

// Outside the component, so links are not rebuilt on every change.
const NavLink = ({ href, ...rest }: ComponentProps<'a'>) => <Link to={href ?? '/'} {...rest} />;
const logo = <Logo />;

export function Shell() {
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
    <AppShell brand="English Dojo" logo={logo} items={items} current={current} link={NavLink}>
      <div className="ui-stack ui-enter" key={pathname}><Outlet /></div>
      <ScrollRestoration />
      <UpdateBetweenSessions />
    </AppShell>
  );
}

export const NotFound = () => (
  <EmptyState icon="search" title="This page does not exist" action={<ButtonTo to="/">Go to Home</ButtonTo>} />
);
