import React, { useEffect } from 'react';
import Header from './Header';
import Footer from './Footer';

export default function Layout({
  children,
  hideHeader = false,
  searchValue,
  onSearchChange,
  onSearchSubmit,
  searchPlaceholder,
  searchRedirectPath,
}) {
  useEffect(() => {
    if (!hideHeader) {
      document.body.classList.remove('no-top-navbar');
      return undefined;
    }

    document.body.classList.add('no-top-navbar');
    return () => {
      document.body.classList.remove('no-top-navbar');
    };
  }, [hideHeader]);

  return (
    <>
      {!hideHeader && (
        <Header
          searchValue={searchValue}
          onSearchChange={onSearchChange}
          onSearchSubmit={onSearchSubmit}
          searchPlaceholder={searchPlaceholder}
          searchRedirectPath={searchRedirectPath}
        />
      )}
      {children}
      <Footer />
    </>
  );
}
