const DEFAULT_ICON = 'https://software.mocosn.in/icon.gif';
const BASE_URL = 'https://software.mocosn.in';

function setMetaAttr(id, attr, value) {
  const el = document.getElementById(id);
  if (el && value) {
    el.setAttribute(attr, value);
  }
}

export function updatePageSeo({
  title,
  description,
  canonicalPath = '/',
  image = DEFAULT_ICON,
  robots = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
}) {
  if (title) {
    document.title = title;
    setMetaAttr('ogTitle', 'content', title);
    setMetaAttr('twitterTitle', 'content', title);
  }

  if (description) {
    setMetaAttr('metaDescription', 'content', description);
    setMetaAttr('ogDescription', 'content', description);
    setMetaAttr('twitterDescription', 'content', description);
  }

  const canonicalUrl = canonicalPath.startsWith('http')
    ? canonicalPath
    : `${BASE_URL}${canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`}`;

  setMetaAttr('metaCanonical', 'href', canonicalUrl);
  setMetaAttr('ogUrl', 'content', canonicalUrl);
  setMetaAttr('twitterUrl', 'content', canonicalUrl);
  setMetaAttr('ogImage', 'content', image || DEFAULT_ICON);
  setMetaAttr('twitterImage', 'content', image || DEFAULT_ICON);
  setMetaAttr('metaRobots', 'content', robots);
}

export function setAppJsonLd(app) {
  let schemaScript = document.getElementById('appJsonLd');
  if (!app) {
    if (schemaScript) schemaScript.remove();
    return;
  }

  if (!schemaScript) {
    schemaScript = document.createElement('script');
    schemaScript.id = 'appJsonLd';
    schemaScript.type = 'application/ld+json';
    document.head.appendChild(schemaScript);
  }

  const categoryName = app.category
    ? app.category.charAt(0).toUpperCase() + app.category.slice(1)
    : 'Application';

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: app.name || 'Android App',
    operatingSystem: 'Android 5.0 and up',
    applicationCategory: categoryName.endsWith('Application') ? categoryName : `${categoryName}Application`,
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    },
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: '4.8',
      ratingCount: Math.max(Number(app.likes || 1), 1),
      bestRating: '5',
      worstRating: '1',
    },
    author: {
      '@type': 'Person',
      name: app.developer || 'Verified Developer',
    },
    description: app.description || `Download ${app.name || 'this app'} APK for Android safely on MocoStore.`,
    image: app.iconUrl || DEFAULT_ICON,
    fileSize: app.size || 'Varies with device',
    softwareVersion: app.version || '1.0.0',
  };

  schemaScript.textContent = JSON.stringify(schema);
}
