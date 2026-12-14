'use strict';

const fs = require('fs');
const path = require('path');

const SITE_URL = 'https://www.advogadothiagorangel.com.br';
const WHATSAPP_URL = 'https://wa.me/5544984410950';
const CATEGORIES = [
  'Direito Tributário',
  'Trabalhista Empresarial',
  'Direito Empresarial',
  'Direito Previdenciário',
  'Direito Cível'
];

const AREA_PAGES = [
  { label: 'Direito Tributário', file: 'direito-tributario.html' },
  { label: 'Trabalhista Empresarial', file: 'direito-trabalhista-empresarial.html' },
  { label: 'Direito Previdenciário', file: 'direito-previdenciario.html' },
  { label: 'Direito Cível e Trânsito', file: 'direito-civel.html' }
];

const MONTHS_PT = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'
];

const ROOT_DIR = __dirname;
const DRAFTS_DIR = path.join(ROOT_DIR, 'rascunhos');
const ARTICLES_DIR = path.join(ROOT_DIR, 'artigos');
const INDEX_PATH = path.join(ROOT_DIR, 'index.html');
const ARTICLES_INDEX_PATH = path.join(ROOT_DIR, 'artigos.html');
const SITEMAP_PATH = path.join(ROOT_DIR, 'sitemap.xml');

const MARKER_START = '<!-- ARTIGOS_RECENTES:START -->';
const MARKER_END = '<!-- ARTIGOS_RECENTES:END -->';

const LEGAL_SERVICE_SCHEMA = {
  '@type': 'LegalService',
  '@id': `${SITE_URL}/#legalservice`,
  name: 'Thiago Rangel Advocacia & Consultoria',
  image: `${SITE_URL}/logo-horizontal.webp`,
  url: SITE_URL,
  telephone: '+5544984410950',
  email: 'thiagorangel.advogado@gmail.com',
  address: {
    '@type': 'PostalAddress',
    streetAddress: 'Av. Pres. Castelo Branco, 3806, Sala 504-A, Zona VI',
    addressLocality: 'Umuarama',
    addressRegion: 'PR',
    addressCountry: 'BR'
  },
  openingHoursSpecification: {
    '@type': 'OpeningHoursSpecification',
    dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    opens: '09:00',
    closes: '18:00'
  },
  priceRange: '$$'
};

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeJsonLd(obj) {
  return JSON.stringify(obj, null, 2).replace(/<\//g, '<\\/');
}

function normalizeSearchText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function slugify(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Formats an ISO date (YYYY-MM-DD) in pt-BR without Date timezone shifting.
 */
function formatDatePtBr(isoDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
  if (!match) return String(isoDate || '');
  const year = match[1];
  const monthIndex = parseInt(match[2], 10) - 1;
  const day = match[3];
  const monthName = MONTHS_PT[monthIndex] || match[2];
  return `${day} de ${monthName} de ${year}`;
}

function estimateReadingTime(markdownBody) {
  const plainText = String(markdownBody || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#>*_\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const wordCount = plainText ? plainText.split(' ').length : 0;
  const minutes = Math.max(1, Math.ceil(wordCount / 200));
  return `${minutes} min de leitura`;
}

function parseFrontmatter(rawContent, fileName) {
  const cleaned = rawContent.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const fmMatch = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(cleaned);

  if (!fmMatch) {
    throw new Error(`Cabeçalho frontmatter (---) inválido ou ausente em ${fileName}.`);
  }

  const meta = {};
  const headerLines = fmMatch[1].split('\n');
  for (const line of headerLines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const sepIndex = trimmed.indexOf(':');
    if (sepIndex === -1) continue;
    const key = trimmed.slice(0, sepIndex).trim();
    let val = trimmed.slice(sepIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    meta[key] = val;
  }

  const required = ['titulo', 'categoria', 'data', 'resumo'];
  for (const field of required) {
    if (!meta[field]) {
      throw new Error(`Campo obrigatório "${field}" ausente no frontmatter de ${fileName}.`);
    }
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.data)) {
    throw new Error(`Formato de data inválido ("${meta.data}") em ${fileName}. Use AAAA-MM-DD.`);
  }

  const rawSlug = meta.slug || path.basename(fileName, '.md') || meta.titulo;
  const slug = slugify(rawSlug);
  if (!slug) {
    throw new Error(`Não foi possível gerar slug válido para ${fileName}.`);
  }

  const body = fmMatch[2].trim();

  return {
    titulo: meta.titulo,
    titleTag: meta.title_tag || '',
    slug,
    categoria: meta.categoria,
    data: meta.data,
    dataFormatada: formatDatePtBr(meta.data),
    resumo: meta.resumo,
    palavrasChave: meta.palavras_chave || meta.categoria,
    tempoLeitura: estimateReadingTime(body),
    bodyMarkdown: body
  };
}

function sanitizeHref(rawHref) {
  const href = String(rawHref || '').trim();
  if (
    href.startsWith('https://') ||
    href.startsWith('http://') ||
    href.startsWith('/') ||
    href.startsWith('./') ||
    href.startsWith('../') ||
    href.startsWith('#')
  ) {
    return escapeHtml(href);
  }
  return '#';
}

function formatInlineMarkdown(rawText) {
  let html = escapeHtml(rawText);

  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
    const safeHref = sanitizeHref(href);
    const isExternal = safeHref.startsWith('http://') || safeHref.startsWith('https://');
    const externalAttrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<a href="${safeHref}"${externalAttrs}>${label}</a>`;
  });

  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');

  return html;
}

function markdownToHtml(markdown) {
  const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  const isBlockStart = (line) => {
    const t = line.trim();
    return (
      t === '' ||
      /^#{1,4}\s+/.test(t) ||
      /^>\s?/.test(t) ||
      /^[-*]\s+/.test(t) ||
      /^\d+\.\s+/.test(t) ||
      /^(\*\s*\*\s*\*|\-\s*\-\s*\-)$/.test(t)
    );
  };

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed === '') {
      i += 1;
      continue;
    }

    if (/^(\*\s*\*\s*\*|\-\s*\-\s*\-)$/.test(trimmed)) {
      blocks.push('<hr>');
      i += 1;
      continue;
    }

    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length === 1 ? 2 : headingMatch[1].length;
      blocks.push(`<h${level}>${formatInlineMarkdown(headingMatch[2].trim())}</h${level}>`);
      i += 1;
      continue;
    }

    if (/^>\s?/.test(trimmed)) {
      const quoteLines = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      const quoteParagraphs = quoteLines
        .join('\n')
        .split(/\n{2,}/)
        .map((p) => p.replace(/\n/g, ' ').trim())
        .filter(Boolean)
        .map((p) => `<p>${formatInlineMarkdown(p)}</p>`)
        .join('\n');
      blocks.push(`<blockquote>\n${quoteParagraphs}\n</blockquote>`);
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(`<li>${formatInlineMarkdown(lines[i].trim().replace(/^[-*]\s+/, ''))}</li>`);
        i += 1;
      }
      blocks.push(`<ul>\n${items.join('\n')}\n</ul>`);
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${formatInlineMarkdown(lines[i].trim().replace(/^\d+\.\s+/, ''))}</li>`);
        i += 1;
      }
      blocks.push(`<ol>\n${items.join('\n')}\n</ol>`);
      continue;
    }

    const paraLines = [];
    while (i < lines.length && !isBlockStart(lines[i])) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push(`<p>${formatInlineMarkdown(paraLines.join(' '))}</p>`);
    }
  }

  return blocks.join('\n\n');
}

function renderHead({
  basePath,
  title,
  description,
  keywords,
  canonicalUrl,
  ogType,
  ogArticleMeta,
  jsonLd
}) {
  const articleMetaTags = ogArticleMeta
    ? `\n    <meta property="article:published_time" content="${escapeHtml(ogArticleMeta.publishedTime)}">
    <meta property="article:section" content="${escapeHtml(ogArticleMeta.section)}">
    <meta property="article:author" content="Dr. Thiago Rangel">`
    : '';

  const keywordsTag = keywords
    ? `\n    <meta name="keywords" content="${escapeHtml(keywords)}">`
    : '';

  return `<!DOCTYPE html>
<html lang="pt-BR" class="scroll-smooth">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}">${keywordsTag}
    
    <!-- URL Canônica -->
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}">

    <!-- Open Graph -->
    <meta property="og:type" content="${escapeHtml(ogType)}">
    <meta property="og:locale" content="pt_BR">
    <meta property="og:url" content="${escapeHtml(canonicalUrl)}">
    <meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(description)}">
    <meta property="og:image" content="${SITE_URL}/foto-rosto.webp">${articleMetaTags}

    <!-- Favicon -->
    <link rel="icon" type="image/webp" href="${basePath}favicon.webp">
    <link rel="apple-touch-icon" href="${basePath}favicon.webp">

    <!-- Google Fonts com preconnect otimizado -->
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@300;400;500;600;700&family=Playfair+Display:wght@400;600;700&display=swap" rel="stylesheet">

    <!-- Tailwind CSS CDN -->
    <script src="https://cdn.tailwindcss.com"></script>
    <script>
        tailwind.config = {
            theme: {
                extend: {
                    colors: {
                        brand: {
                            black: '#121212',
                            card: '#1B1B1B',
                            surface: '#242424',
                            gold: '#B99458',
                            goldLight: '#D8B67D',
                            goldDark: '#8F6F38',
                            ivory: '#F5F2EC',
                            titanium: '#5C5C5C',
                            muted: '#CCCCCC',
                            border: 'rgba(185, 148, 88, 0.22)'
                        }
                    },
                    fontFamily: {
                        serif: ['"Playfair Display"', 'serif'],
                        sans: ['"Montserrat"', 'sans-serif']
                    }
                }
            }
        }
    </script>

    <!-- Schema.org -->
    <script type="application/ld+json">
${safeJsonLd(jsonLd)}
    </script>

    <style>
        .gold-gradient-text {
            background: linear-gradient(135deg, #F5F2EC 10%, #D8B67D 55%, #B99458 100%);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
        }

        .hero-pattern {
            background-color: #121212;
            background-image: radial-gradient(circle at 50% 10%, rgba(185, 148, 88, 0.12) 0%, transparent 60%),
                              linear-gradient(to bottom, rgba(18, 18, 18, 0.75), #121212);
        }

        .card-glow:hover {
            box-shadow: 0 10px 30px -10px rgba(185, 148, 88, 0.18);
            border-color: rgba(185, 148, 88, 0.55);
            transform: translateY(-4px);
        }

        .glass-header {
            background: rgba(18, 18, 18, 0.94);
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
        }

        .article-content h2 {
            font-family: "Playfair Display", serif;
            font-size: 1.65rem;
            line-height: 1.3;
            font-weight: 700;
            color: #F5F2EC;
            margin-top: 2.5rem;
            margin-bottom: 1rem;
        }

        .article-content h3 {
            font-family: "Playfair Display", serif;
            font-size: 1.3rem;
            line-height: 1.35;
            font-weight: 600;
            color: #D8B67D;
            margin-top: 2rem;
            margin-bottom: 0.75rem;
        }

        .article-content h4 {
            font-family: "Montserrat", sans-serif;
            font-size: 1.05rem;
            font-weight: 600;
            color: #F5F2EC;
            margin-top: 1.5rem;
            margin-bottom: 0.5rem;
        }

        .article-content p {
            color: #CCCCCC;
            font-size: 1.03rem;
            line-height: 1.85;
            font-weight: 300;
            margin-bottom: 1.35rem;
        }

        .article-content strong {
            color: #F5F2EC;
            font-weight: 600;
        }

        .article-content ul,
        .article-content ol {
            margin: 1.25rem 0 1.5rem 1.25rem;
            color: #CCCCCC;
            font-size: 1rem;
            line-height: 1.8;
            font-weight: 300;
        }

        .article-content ul {
            list-style-type: disc;
        }

        .article-content ol {
            list-style-type: decimal;
        }

        .article-content li {
            margin-bottom: 0.65rem;
            padding-left: 0.35rem;
        }

        .article-content li::marker {
            color: #D8B67D;
        }

        .article-content blockquote {
            margin: 2rem 0;
            padding: 1.25rem 1.5rem;
            background-color: #1B1B1B;
            border-left: 3px solid #B99458;
            border-radius: 0 0.75rem 0.75rem 0;
        }

        .article-content blockquote p {
            margin-bottom: 0;
            color: #F5F2EC;
            font-style: italic;
            font-size: 0.98rem;
            line-height: 1.75;
        }

        .article-content a {
            color: #D8B67D;
            text-decoration: underline;
            text-underline-offset: 3px;
        }

        .article-content a:hover {
            color: #F5F2EC;
        }

        .article-content hr {
            border-color: rgba(185, 148, 88, 0.22);
            margin: 2.25rem 0;
        }

        details summary::-webkit-details-marker {
            display: none;
        }

        ::-webkit-scrollbar {
            width: 8px;
        }
        ::-webkit-scrollbar-track {
            background: #121212;
        }
        ::-webkit-scrollbar-thumb {
            background: #2a2a2a;
            border-radius: 4px;
        }
        ::-webkit-scrollbar-thumb:hover {
            background: #B99458;
        }
    </style>
</head>`;
}

function renderHeader({ basePath, isArticlesActive }) {
  const articlesDesktopClass = isArticlesActive
    ? 'text-brand-goldLight transition-colors py-1 font-semibold'
    : 'hover:text-brand-goldLight transition-colors py-1';
  const articlesMobileClass = isArticlesActive
    ? 'mobile-link block px-3 py-2 rounded-md text-base font-semibold text-brand-goldLight bg-brand-card'
    : 'mobile-link block px-3 py-2 rounded-md text-base font-medium text-brand-ivory hover:bg-brand-card hover:text-brand-goldLight';

  const desktopDropdownItems = AREA_PAGES.map(
    (area) =>
      `                            <a href="${basePath}${area.file}" class="block px-4 py-2.5 text-xs font-medium text-brand-ivory hover:bg-brand-surface hover:text-brand-goldLight transition-colors">${escapeHtml(area.label)}</a>`
  ).join('\n');

  const mobileAreaSublinks = AREA_PAGES.map(
    (area) =>
      `                <a href="${basePath}${area.file}" class="mobile-link block px-3 py-1.5 rounded-md text-sm font-normal text-brand-muted hover:bg-brand-card hover:text-brand-goldLight">${escapeHtml(area.label)}</a>`
  ).join('\n');

  return `    <!-- ================= 1. HEADER / NAVEGAÇÃO ================= -->
    <header class="fixed top-0 left-0 w-full z-40 glass-header border-b border-brand-border/40 transition-all duration-300" id="main-header">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
            
            <!-- Logo Oficial -->
            <a href="${basePath}index.html#inicio" class="flex items-center group" aria-label="Ir para o início">
                <img src="${basePath}logo-horizontal.webp" 
                     alt="Thiago Rangel Advocacia & Consultoria" 
                     width="240"
                     height="48"
                     fetchpriority="high"
                     class="h-10 sm:h-12 w-auto max-w-[200px] sm:max-w-[240px] object-contain transition-transform group-hover:scale-105">
            </a>

            <!-- Menu Desktop -->
            <nav class="hidden md:flex items-center space-x-8 text-sm font-medium text-brand-ivory" aria-label="Navegação Principal">
                <a href="${basePath}index.html#inicio" class="hover:text-brand-goldLight transition-colors py-1">Início</a>
                <div class="relative group py-2">
                    <a href="${basePath}index.html#areas" class="inline-flex items-center hover:text-brand-goldLight transition-colors py-1">
                        Áreas de Atuação
                        <svg class="w-3.5 h-3.5 ml-1.5 text-brand-goldLight transition-transform duration-200 group-hover:rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
                    </a>
                    <div class="absolute left-0 top-full pt-2 w-64 opacity-0 invisible translate-y-1 group-hover:opacity-100 group-hover:visible group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:visible group-focus-within:translate-y-0 transition-all duration-200 z-50">
                        <div class="bg-brand-card border border-brand-border rounded-xl shadow-2xl py-2 backdrop-blur-md">
${desktopDropdownItems}
                        </div>
                    </div>
                </div>
                <a href="${basePath}index.html#sobre" class="hover:text-brand-goldLight transition-colors py-1">O Escritório</a>
                <a href="${basePath}index.html#diferenciais" class="hover:text-brand-goldLight transition-colors py-1">Diferenciais</a>
                <a href="${basePath}artigos.html" class="${articlesDesktopClass}">Artigos</a>
                <a href="${basePath}index.html#contato" class="hover:text-brand-goldLight transition-colors py-1">Contato</a>
            </nav>

            <!-- Botão de Ação CTA Header -->
            <div class="hidden sm:flex items-center">
                <a href="${WHATSAPP_URL}?text=Ol%C3%A1,%20Dr.%20Thiago.%20Gostaria%20de%20um%20atendimento%20jur%C3%ADdico." target="_blank" rel="noopener noreferrer" 
                   class="inline-flex items-center px-4 py-2.5 rounded-lg text-xs font-semibold uppercase tracking-wider bg-transparent border border-brand-goldLight text-brand-goldLight hover:bg-brand-gold hover:text-brand-black transition-all duration-300 shadow-sm">
                    <svg class="w-4 h-4 mr-2 fill-current" viewBox="0 0 24 24"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
                    Atendimento Direto
                </a>
            </div>

            <!-- Botão Mobile Menu Hamburger -->
            <button id="mobile-menu-btn" aria-label="Abrir Menu de Navegação" aria-expanded="false" class="md:hidden text-brand-ivory hover:text-brand-goldLight focus:outline-none p-2">
                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"></path></svg>
            </button>
        </div>

        <!-- Menu Mobile Drawer -->
        <div id="mobile-menu" class="hidden md:hidden bg-brand-black/95 border-b border-brand-border px-4 pt-3 pb-6 space-y-3">
            <a href="${basePath}index.html#inicio" class="mobile-link block px-3 py-2 rounded-md text-base font-medium text-brand-ivory hover:bg-brand-card hover:text-brand-goldLight">Início</a>
            <a href="${basePath}index.html#areas" class="mobile-link block px-3 py-2 rounded-md text-base font-medium text-brand-ivory hover:bg-brand-card hover:text-brand-goldLight">Áreas de Atuação</a>
            <div class="pl-4 ml-3 border-l border-brand-border/60 space-y-1">
${mobileAreaSublinks}
            </div>
            <a href="${basePath}index.html#sobre" class="mobile-link block px-3 py-2 rounded-md text-base font-medium text-brand-ivory hover:bg-brand-card hover:text-brand-goldLight">O Escritório</a>
            <a href="${basePath}index.html#diferenciais" class="mobile-link block px-3 py-2 rounded-md text-base font-medium text-brand-ivory hover:bg-brand-card hover:text-brand-goldLight">Diferenciais</a>
            <a href="${basePath}artigos.html" class="${articlesMobileClass}">Artigos</a>
            <a href="${basePath}index.html#contato" class="mobile-link block px-3 py-2 rounded-md text-base font-medium text-brand-ivory hover:bg-brand-card hover:text-brand-goldLight">Contato & Localização</a>
            <div class="pt-2">
                <a href="${WHATSAPP_URL}?text=Ol%C3%A1,%20Dr.%20Thiago.%20Gostaria%20de%20um%20atendimento%20jur%C3%ADdico." target="_blank" rel="noopener noreferrer" 
                   class="w-full flex items-center justify-center px-4 py-3 rounded-lg text-sm font-semibold bg-brand-gold text-brand-black hover:bg-brand-goldLight transition-colors">
                    <svg class="w-4 h-4 mr-2 fill-current" viewBox="0 0 24 24"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
                    Falar com o Advogado
                </a>
            </div>
        </div>
    </header>`;
}

function renderFooter({ basePath }) {
  const footerAreaLinks = AREA_PAGES.map(
    (area) =>
      `                        <li><a href="${basePath}${area.file}" class="hover:text-brand-goldLight transition-colors">${escapeHtml(area.label)}</a></li>`
  ).join('\n');

  return `    <!-- ================= FOOTER ================= -->
    <footer class="bg-brand-black border-t border-brand-border/40 pt-16 pb-12 text-brand-muted text-xs">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            
            <div class="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-brand-border/30">
                
                <!-- Coluna 1: Logo Oficial -->
                <div class="md:col-span-4 space-y-4">
                    <div class="flex items-center">
                        <img src="${basePath}logo-horizontal.webp" 
                             alt="Thiago Rangel Advocacia & Consultoria" 
                             width="260"
                             height="56"
                             loading="lazy"
                             class="h-12 sm:h-14 w-auto max-w-[220px] sm:max-w-[260px] object-contain">
                    </div>
                    <p class="text-xs text-brand-muted leading-relaxed font-light max-w-sm mt-2">
                        Sociedade individual de advocacia sediada em Umuarama - PR. Prestação de serviços jurídicos estratégicos para empresas e pessoas físicas em todo o Brasil.
                    </p>
                </div>

                <!-- Coluna 2: Navegação -->
                <div class="md:col-span-2 space-y-3">
                    <div class="text-xs font-bold uppercase tracking-wider text-brand-ivory">Navegação</div>
                    <ul class="space-y-2">
                        <li><a href="${basePath}index.html#inicio" class="hover:text-brand-goldLight transition-colors">Início</a></li>
                        <li><a href="${basePath}index.html#areas" class="hover:text-brand-goldLight transition-colors">Áreas de Atuação</a></li>
                        <li><a href="${basePath}index.html#sobre" class="hover:text-brand-goldLight transition-colors">Dr. Thiago Rangel</a></li>
                        <li><a href="${basePath}index.html#diferenciais" class="hover:text-brand-goldLight transition-colors">Diferenciais</a></li>
                        <li><a href="${basePath}artigos.html" class="hover:text-brand-goldLight transition-colors">Artigos</a></li>
                        <li><a href="${basePath}index.html#contato" class="hover:text-brand-goldLight transition-colors">Fale Conosco</a></li>
                    </ul>
                </div>

                <!-- Coluna 3: Áreas de Atuação -->
                <div class="md:col-span-3 space-y-3">
                    <div class="text-xs font-bold uppercase tracking-wider text-brand-ivory">Áreas de Atuação</div>
                    <ul class="space-y-2">
${footerAreaLinks}
                    </ul>
                </div>

                <!-- Coluna 4: Registro & Informações Legais -->
                <div class="md:col-span-3 space-y-3">
                    <div class="text-xs font-bold uppercase tracking-wider text-brand-ivory">Registro Profissional</div>
                    <p class="text-sm text-brand-ivory font-medium">OAB/PR nº 137.768</p>
                    <p class="text-[11px] leading-relaxed text-brand-muted font-light">
                        Atendimento com sigilo profissional, discrição e planejamento jurídico customizado. Consultas presenciais sob agendamento em Umuarama-PR ou por videoconferência para clientes em todo o território nacional.
                    </p>
                </div>

            </div>

            <!-- Copyright e Direitos -->
            <div class="pt-8 flex flex-col sm:flex-row items-center justify-between text-[11px] space-y-4 sm:space-y-0">
                <p>&copy; 2026 Thiago Rangel Advocacia & Consultoria. Todos os direitos reservados.</p>
                <div class="flex space-x-6">
                    <a href="${basePath}index.html#contato" class="hover:text-brand-goldLight transition-colors">Termos de Uso</a>
                    <a href="${basePath}index.html#contato" class="hover:text-brand-goldLight transition-colors">Política de Privacidade</a>
                    <a href="${basePath}index.html#contato" class="hover:text-brand-goldLight transition-colors">Conformidade LGPD</a>
                </div>
            </div>

        </div>
    </footer>

    <!-- ================= BOTÃO FLUTUANTE WHATSAPP ================= -->
    <a href="${WHATSAPP_URL}?text=Ol%C3%A1,%20Dr.%20Thiago.%20Gostaria%20de%20um%20atendimento%20jur%C3%ADdico." 
       target="_blank" rel="noopener noreferrer" 
       aria-label="Falar com Dr. Thiago Rangel no WhatsApp"
       class="fixed bottom-6 right-6 z-40 bg-brand-gold text-brand-black p-4 rounded-full shadow-2xl hover:scale-110 hover:bg-brand-goldLight transition-all duration-300 flex items-center justify-center group">
        <span class="absolute right-full mr-3 bg-brand-card text-brand-ivory text-xs px-3 py-1.5 rounded-lg border border-brand-gold/40 shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
            Falar com Dr. Thiago
        </span>
        <svg class="w-6 h-6 fill-current" viewBox="0 0 24 24"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
    </a>`;
}

const SHARED_NAV_SCRIPT = `    <script>
        const mobileMenuBtn = document.getElementById('mobile-menu-btn');
        const mobileMenu = document.getElementById('mobile-menu');
        const mobileLinks = document.querySelectorAll('.mobile-link');

        if (mobileMenuBtn && mobileMenu) {
            mobileMenuBtn.addEventListener('click', () => {
                const isHidden = mobileMenu.classList.toggle('hidden');
                mobileMenuBtn.setAttribute('aria-expanded', !isHidden);
            });

            mobileLinks.forEach(link => {
                link.addEventListener('click', () => {
                    mobileMenu.classList.add('hidden');
                    mobileMenuBtn.setAttribute('aria-expanded', 'false');
                });
            });
        }

        window.addEventListener('scroll', () => {
            const header = document.getElementById('main-header');
            if (!header) return;
            if (window.scrollY > 40) {
                header.classList.add('py-1', 'shadow-2xl');
            } else {
                header.classList.remove('py-1', 'shadow-2xl');
            }
        });
    </script>`;

function renderArticleCard(article, hrefPrefix) {
  const href = `${hrefPrefix}${encodeURIComponent(article.slug)}.html`;
  const searchPayload = normalizeSearchText(
    `${article.titulo} ${article.resumo} ${article.categoria} ${article.palavrasChave}`
  );

  return `                    <article class="article-card group bg-brand-card p-6 rounded-2xl border border-brand-border transition-all duration-300 card-glow flex flex-col justify-between" data-category="${escapeHtml(article.categoria)}" data-search="${escapeHtml(searchPayload)}">
                        <div>
                            <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
                                <span class="text-[10px] uppercase font-bold tracking-widest text-brand-goldLight bg-brand-surface border border-brand-border px-2.5 py-1 rounded">
                                    ${escapeHtml(article.categoria)}
                                </span>
                                <span class="text-[11px] text-brand-muted font-light">
                                    ${escapeHtml(article.tempoLeitura)}
                                </span>
                            </div>
                            <time datetime="${escapeHtml(article.data)}" class="block text-xs text-brand-goldLight/90 font-medium mb-2">
                                ${escapeHtml(article.dataFormatada)}
                            </time>
                            <h2 class="font-serif text-xl font-bold text-brand-ivory mb-3 leading-snug group-hover:text-brand-goldLight transition-colors">
                                <a href="${href}" class="focus:outline-none">
                                    ${escapeHtml(article.titulo)}
                                </a>
                            </h2>
                            <p class="text-xs text-brand-muted leading-relaxed font-light mb-5">
                                ${escapeHtml(article.resumo)}
                            </p>
                        </div>
                        <a href="${href}" class="inline-flex items-center text-xs font-semibold text-brand-goldLight hover:text-brand-ivory pt-4 border-t border-brand-border/40">
                            Ler artigo completo
                            <svg class="w-3 h-3 ml-1.5 inline transition-transform group-hover:translate-x-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7"></path></svg>
                        </a>
                    </article>`;
}

function selectRelatedArticles(currentArticle, allArticles) {
  const others = allArticles.filter((item) => item.slug !== currentArticle.slug);
  const sameCategory = others.filter((item) => item.categoria === currentArticle.categoria);
  const differentCategory = others.filter((item) => item.categoria !== currentArticle.categoria);
  return [...sameCategory, ...differentCategory].slice(0, 3);
}

function renderRelatedSection(currentArticle, allArticles) {
  const related = selectRelatedArticles(currentArticle, allArticles);

  if (related.length === 0) {
    return `        <!-- ================= LEIA TAMBÉM ================= -->
        <section class="py-16 bg-brand-card/30 border-t border-brand-border/30">
            <div class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
                <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-brand-card p-6 sm:p-8 rounded-2xl border border-brand-border">
                    <div>
                        <span class="text-[11px] uppercase tracking-[0.2em] text-brand-goldLight font-semibold">Leitura Complementar</span>
                        <h2 class="font-serif text-xl sm:text-2xl font-bold text-brand-ivory mt-1">
                            Leia também
                        </h2>
                        <p class="text-xs sm:text-sm text-brand-muted font-light mt-1.5">
                            Acesse o índice completo de publicações técnicas para empresas e orientações previdenciárias.
                        </p>
                    </div>
                    <a href="../artigos.html" class="shrink-0 inline-flex items-center justify-center px-5 py-3 rounded-xl text-xs font-semibold uppercase tracking-wider border border-brand-goldLight text-brand-goldLight hover:bg-brand-gold hover:text-brand-black transition-all duration-300">
                        Ver todos os artigos
                    </a>
                </div>
            </div>
        </section>`;
  }

  const cardsHtml = related.map((item) => renderArticleCard(item, '')).join('\n');

  return `        <!-- ================= LEIA TAMBÉM ================= -->
        <section class="py-20 bg-brand-card/30 border-t border-brand-border/30">
            <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div class="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-10">
                    <div>
                        <span class="text-xs uppercase tracking-[0.25em] text-brand-goldLight font-semibold">Leitura Complementar</span>
                        <h2 class="font-serif text-2xl sm:text-3xl font-bold text-brand-ivory mt-2">
                            Leia também
                        </h2>
                    </div>
                    <a href="../artigos.html" class="inline-flex items-center text-xs font-semibold uppercase tracking-wider text-brand-goldLight hover:text-brand-ivory transition-colors">
                        Ver índice completo
                        <svg class="w-3 h-3 ml-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7"></path></svg>
                    </a>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
${cardsHtml}
                </div>
            </div>
        </section>`;
}

function extractFaqSection(markdownBody) {
  const normalized = String(markdownBody || '').replace(/\r\n/g, '\n');
  const faqHeadingMatch = /\n##\s+(D[úu]vidas\s+[Ff]requentes[^\n]*)\n([\s\S]*)$/.exec(normalized);

  if (!faqHeadingMatch) {
    return { mainMarkdown: markdownBody, faqTitle: null, faqItems: [] };
  }

  const faqTitle = faqHeadingMatch[1].trim();
  const faqSectionBody = faqHeadingMatch[2].trim();
  const questionBlocks = faqSectionBody.split(/\n(?=###\s+)/);
  const faqItems = [];

  for (const block of questionBlocks) {
    const match = /^###\s+([^\n]+)\n+([\s\S]+)$/.exec(block.trim());
    if (!match) continue;
    const question = match[1].trim();
    const answer = match[2].replace(/\n+/g, ' ').trim();
    if (question && answer) {
      faqItems.push({ question, answer });
    }
  }

  if (faqItems.length === 0) {
    return { mainMarkdown: markdownBody, faqTitle: null, faqItems: [] };
  }

  const mainMarkdown = normalized.slice(0, faqHeadingMatch.index).trim();
  return { mainMarkdown, faqTitle, faqItems };
}

function renderFaqSection(faqTitle, faqItems) {
  if (!faqItems || faqItems.length === 0) return '';

  const itemsHtml = faqItems
    .map(
      (item) => `                    <details class="group bg-brand-card border border-brand-border rounded-xl p-5 sm:p-6 transition-colors open:border-brand-gold/50">
                        <summary class="flex items-center justify-between gap-4 cursor-pointer list-none font-serif text-base sm:text-lg font-semibold text-brand-ivory">
                            <span>${escapeHtml(item.question)}</span>
                            <svg class="w-4 h-4 text-brand-goldLight shrink-0 transition-transform duration-200 group-open:rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
                        </summary>
                        <p class="mt-4 pt-4 border-t border-brand-border/40 text-xs sm:text-sm text-brand-muted leading-relaxed font-light">
                            ${formatInlineMarkdown(item.answer)}
                        </p>
                    </details>`
    )
    .join('\n');

  return `
                <!-- ================= DÚVIDAS FREQUENTES ================= -->
                <section aria-label="Dúvidas Frequentes" class="mt-14 pt-10 border-t border-brand-border/40">
                    <div class="mb-8">
                        <span class="text-xs uppercase tracking-[0.25em] text-brand-goldLight font-semibold">Esclarecimentos</span>
                        <h2 class="font-serif text-2xl sm:text-3xl font-bold text-brand-ivory mt-2">
                            ${escapeHtml(faqTitle)}
                        </h2>
                    </div>
                    <div class="space-y-4">
${itemsHtml}
                    </div>
                </section>`;
}

function renderArticlePage(article, allArticles) {
  const canonicalUrl = `${SITE_URL}/artigos/${article.slug}.html`;
  const pageTitle = article.titleTag || `${article.titulo} | Thiago Rangel Advocacia & Consultoria`;
  const categoryFilterUrl = `../artigos.html?categoria=${encodeURIComponent(article.categoria)}`;
  const { mainMarkdown, faqTitle, faqItems } = extractFaqSection(article.bodyMarkdown);
  const bodyHtml = markdownToHtml(mainMarkdown);
  const faqHtml = renderFaqSection(faqTitle, faqItems);
  const whatsappText = encodeURIComponent(
    `Olá, Dr. Thiago. Li o artigo "${article.titulo}" e gostaria de uma orientação jurídica.`
  );

  const graphNodes = [
    {
      '@type': 'Article',
      headline: article.titulo,
      description: article.resumo,
      image: `${SITE_URL}/foto-rosto.webp`,
      datePublished: article.data,
      dateModified: article.data,
      author: {
        '@type': 'Person',
        name: 'Dr. Thiago Rangel',
        url: `${SITE_URL}/#sobre`
      },
      publisher: {
        '@id': `${SITE_URL}/#legalservice`
      },
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': canonicalUrl
      },
      articleSection: article.categoria,
      keywords: article.palavrasChave,
      inLanguage: 'pt-BR'
    },
    LEGAL_SERVICE_SCHEMA,
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Início',
          item: `${SITE_URL}/`
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Artigos',
          item: `${SITE_URL}/artigos.html`
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: article.categoria,
          item: `${SITE_URL}/artigos.html?categoria=${encodeURIComponent(article.categoria)}`
        },
        {
          '@type': 'ListItem',
          position: 4,
          name: article.titulo,
          item: canonicalUrl
        }
      ]
    }
  ];

  if (faqItems.length > 0) {
    graphNodes.push({
      '@type': 'FAQPage',
      mainEntity: faqItems.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.answer
        }
      }))
    });
  }

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': graphNodes
  };

  const headHtml = renderHead({
    basePath: '../',
    title: pageTitle,
    description: article.resumo,
    keywords: article.palavrasChave,
    canonicalUrl,
    ogType: 'article',
    ogArticleMeta: {
      publishedTime: article.data,
      section: article.categoria
    },
    jsonLd
  });

  const headerHtml = renderHeader({ basePath: '../', isArticlesActive: true });
  const relatedHtml = renderRelatedSection(article, allArticles);
  const footerHtml = renderFooter({ basePath: '../' });

  return `${headHtml}
<body class="bg-brand-black text-brand-ivory font-sans antialiased selection:bg-brand-gold selection:text-brand-black">

${headerHtml}

    <main id="conteudo-principal">

        <!-- ================= CABEÇALHO DO ARTIGO ================= -->
        <section class="hero-pattern pt-32 pb-14 border-b border-brand-border/30">
            <div class="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
                
                <!-- Breadcrumb -->
                <nav aria-label="Breadcrumb" class="mb-8 text-xs text-brand-muted">
                    <ol class="flex flex-wrap items-center gap-2">
                        <li><a href="../index.html" class="hover:text-brand-goldLight transition-colors">Início</a></li>
                        <li aria-hidden="true" class="text-brand-titanium">&gt;</li>
                        <li><a href="../artigos.html" class="hover:text-brand-goldLight transition-colors">Artigos</a></li>
                        <li aria-hidden="true" class="text-brand-titanium">&gt;</li>
                        <li><a href="${categoryFilterUrl}" class="text-brand-goldLight hover:text-brand-ivory transition-colors font-medium">${escapeHtml(article.categoria)}</a></li>
                    </ol>
                </nav>

                <!-- Metadados -->
                <div class="flex flex-wrap items-center gap-3 mb-5">
                    <span class="text-[11px] uppercase font-bold tracking-widest text-brand-goldLight bg-brand-card border border-brand-gold/40 px-3 py-1 rounded-full">
                        ${escapeHtml(article.categoria)}
                    </span>
                    <span class="text-xs text-brand-muted flex items-center">
                        <svg class="w-3.5 h-3.5 mr-1.5 text-brand-goldLight" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>
                        <time datetime="${escapeHtml(article.data)}">${escapeHtml(article.dataFormatada)}</time>
                    </span>
                    <span class="text-xs text-brand-muted flex items-center">
                        <svg class="w-3.5 h-3.5 mr-1.5 text-brand-goldLight" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                        ${escapeHtml(article.tempoLeitura)}
                    </span>
                </div>

                <!-- Título -->
                <h1 class="font-serif text-3xl sm:text-4xl md:text-[2.65rem] font-bold text-brand-ivory leading-tight mb-5">
                    ${escapeHtml(article.titulo)}
                </h1>

                <!-- Resumo Introdutório -->
                <p class="text-base sm:text-lg text-brand-muted leading-relaxed font-light">
                    ${escapeHtml(article.resumo)}
                </p>

            </div>
        </section>

        <!-- ================= CORPO DO ARTIGO ================= -->
        <article class="py-14 sm:py-16 bg-brand-black">
            <div class="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
                
                <div class="article-content">
${bodyHtml}
                </div>${faqHtml}

                <!-- ================= BLOCO INSTITUCIONAL OAB ================= -->
                <aside aria-label="Nota Informativa e Assinatura Profissional" class="mt-14 bg-brand-card border border-brand-border rounded-2xl p-6 sm:p-8 shadow-xl">
                    <div class="text-[11px] uppercase tracking-[0.2em] text-brand-goldLight font-semibold mb-3">
                        Nota Informativa • Provimento 205/2021 da OAB
                    </div>
                    <p class="text-xs text-brand-muted leading-relaxed font-light mb-6">
                        Este conteúdo possui caráter exclusivamente informativo e educativo, elaborado em conformidade com o Provimento nº 205/2021 do Conselho Federal da OAB. A leitura deste material não substitui a análise técnica individualizada de documentos, contratos ou circunstâncias concretas por profissional habilitado.
                    </p>

                    <div class="pt-5 border-t border-brand-border/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
                        <div class="flex items-center space-x-3.5">
                            <img src="../foto-rosto.webp" 
                                 alt="Dr. Thiago Rangel" 
                                 width="52"
                                 height="52"
                                 loading="lazy"
                                 class="w-13 h-13 rounded-full object-cover border border-brand-gold shrink-0"
                                 style="width: 52px; height: 52px;">
                            <div>
                                <div class="text-sm font-serif font-bold text-brand-ivory">
                                    Dr. Thiago Rangel | OAB/PR 137.768
                                </div>
                                <div class="text-xs text-brand-muted font-light mt-0.5">
                                    Thiago Rangel Advocacia &amp; Consultoria (Umuarama-PR)
                                </div>
                            </div>
                        </div>

                        <a href="${WHATSAPP_URL}?text=${whatsappText}" 
                           target="_blank" 
                           rel="noopener noreferrer" 
                           class="inline-flex items-center justify-center px-4 py-2.5 rounded-lg text-xs font-semibold uppercase tracking-wider bg-transparent border border-brand-goldLight text-brand-goldLight hover:bg-brand-gold hover:text-brand-black transition-all duration-300 shrink-0">
                            <svg class="w-4 h-4 mr-2 fill-current" viewBox="0 0 24 24"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
                            Contato via WhatsApp
                        </a>
                    </div>
                </aside>

            </div>
        </article>

${relatedHtml}

    </main>

${footerHtml}

${SHARED_NAV_SCRIPT}
</body>
</html>
`;
}

function renderArticlesIndexPage(articles) {
  const canonicalUrl = `${SITE_URL}/artigos.html`;
  const pageTitle = 'Artigos e Análises Jurídicas | Thiago Rangel Advocacia & Consultoria';
  const description =
    'Artigos técnicos e informativos para empresas e orientações previdenciárias em Direito Tributário, Trabalhista Empresarial, Direito Empresarial e Direito Previdenciário.';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: 'Artigos e Análises Jurídicas',
        description,
        url: canonicalUrl,
        inLanguage: 'pt-BR',
        isPartOf: {
          '@id': `${SITE_URL}/#legalservice`
        }
      },
      LEGAL_SERVICE_SCHEMA
    ]
  };

  const headHtml = renderHead({
    basePath: '',
    title: pageTitle,
    description,
    keywords: 'artigos jurídicos, direito tributário, trabalhista empresarial, direito empresarial, direito previdenciário, Umuarama PR',
    canonicalUrl,
    ogType: 'website',
    ogArticleMeta: null,
    jsonLd
  });

  const headerHtml = renderHeader({ basePath: '', isArticlesActive: true });
  const footerHtml = renderFooter({ basePath: '' });

  const filterButtonsHtml = ['Todos', ...CATEGORIES]
    .map((category, index) => {
      const isDefault = index === 0;
      const activeClasses = isDefault
        ? 'bg-brand-gold text-brand-black border-brand-gold'
        : 'bg-brand-card text-brand-ivory border-brand-border hover:border-brand-goldLight';
      return `                    <button type="button" class="category-filter-btn px-4 py-2 rounded-full text-xs font-semibold tracking-wider border transition-all ${activeClasses}" data-category="${escapeHtml(category)}" aria-pressed="${isDefault ? 'true' : 'false'}">
                        ${escapeHtml(category)}
                    </button>`;
    })
    .join('\n');

  const cardsHtml = articles.map((article) => renderArticleCard(article, 'artigos/')).join('\n');

  return `${headHtml}
<body class="bg-brand-black text-brand-ivory font-sans antialiased selection:bg-brand-gold selection:text-brand-black">

${headerHtml}

    <main id="conteudo-principal">

        <!-- ================= CABEÇALHO EDITORIAL ================= -->
        <section class="hero-pattern pt-32 sm:pt-36 pb-16 border-b border-brand-border/30">
            <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
                <div class="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-brand-card border border-brand-gold/40 text-[11px] sm:text-xs text-brand-goldLight tracking-wider uppercase mb-6 shadow-sm">
                    <span class="w-2 h-2 rounded-full bg-brand-goldLight"></span>
                    <span>Publicações &amp; Informativos</span>
                </div>

                <h1 class="font-serif text-3xl sm:text-5xl font-bold tracking-tight text-brand-ivory max-w-3xl mx-auto leading-tight mb-5">
                    Artigos e Análises <span class="gold-gradient-text">Jurídicas</span>
                </h1>

                <p class="text-brand-muted text-sm sm:text-lg max-w-2xl mx-auto leading-relaxed font-light">
                    Publicações técnicas de caráter informativo voltadas à gestão jurídica empresarial, prevenção de passivos e orientações previdenciárias.
                </p>
            </div>
        </section>

        <!-- ================= BUSCA, FILTROS E LISTAGEM ================= -->
        <section class="py-16 sm:py-20 bg-brand-black">
            <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

                <!-- Barra de Busca e Filtros -->
                <div class="bg-brand-card/70 border border-brand-border rounded-2xl p-5 sm:p-6 mb-10 space-y-5">
                    <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                        <div class="relative flex-1">
                            <label for="search-input" class="sr-only">Buscar artigos por título ou palavra-chave</label>
                            <svg class="w-4 h-4 text-brand-goldLight absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>
                            <input type="search" 
                                   id="search-input" 
                                   placeholder="Buscar por título, tema ou palavra-chave..." 
                                   class="w-full bg-brand-surface border border-brand-border rounded-xl pl-11 pr-4 py-3 text-sm text-brand-ivory placeholder-brand-muted/70 focus:outline-none focus:border-brand-gold transition-colors">
                        </div>
                        <div class="text-xs text-brand-muted shrink-0" id="results-counter" aria-live="polite">
                            Exibindo ${articles.length} ${articles.length === 1 ? 'artigo' : 'artigos'}
                        </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar artigos por categoria">
${filterButtonsHtml}
                    </div>
                </div>

                <!-- Grade de Artigos -->
                <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" id="articles-grid">
${cardsHtml}
                </div>

                <!-- Estado Vazio -->
                <div id="empty-state" class="hidden text-center py-16 px-6 bg-brand-card border border-brand-border rounded-2xl">
                    <h2 class="font-serif text-xl font-bold text-brand-ivory mb-2">Nenhum artigo encontrado</h2>
                    <p class="text-sm text-brand-muted font-light mb-5">
                        Não localizamos publicações com os termos ou categoria selecionados.
                    </p>
                    <button type="button" id="reset-filters-btn" class="px-5 py-2.5 rounded-lg text-xs font-semibold uppercase tracking-wider border border-brand-goldLight text-brand-goldLight hover:bg-brand-gold hover:text-brand-black transition-colors">
                        Limpar filtros
                    </button>
                </div>

            </div>
        </section>

    </main>

${footerHtml}

${SHARED_NAV_SCRIPT}
    <script>
        (function () {
            const searchInput = document.getElementById('search-input');
            const filterButtons = Array.from(document.querySelectorAll('.category-filter-btn'));
            const cards = Array.from(document.querySelectorAll('#articles-grid .article-card'));
            const emptyState = document.getElementById('empty-state');
            const resultsCounter = document.getElementById('results-counter');
            const resetFiltersBtn = document.getElementById('reset-filters-btn');

            let activeCategory = 'Todos';

            function normalizeText(value) {
                return String(value || '')
                    .normalize('NFD')
                    .replace(/[\\u0300-\\u036f]/g, '')
                    .toLowerCase()
                    .trim();
            }

            function syncFilterButtons() {
                filterButtons.forEach((btn) => {
                    const isMatch = btn.getAttribute('data-category') === activeCategory;
                    btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
                    if (isMatch) {
                        btn.classList.add('bg-brand-gold', 'text-brand-black', 'border-brand-gold');
                        btn.classList.remove('bg-brand-card', 'text-brand-ivory', 'border-brand-border');
                    } else {
                        btn.classList.remove('bg-brand-gold', 'text-brand-black', 'border-brand-gold');
                        btn.classList.add('bg-brand-card', 'text-brand-ivory', 'border-brand-border');
                    }
                });
            }

            function applyFilters() {
                const query = normalizeText(searchInput ? searchInput.value : '');
                let visibleCount = 0;

                cards.forEach((card) => {
                    const cardCategory = card.getAttribute('data-category') || '';
                    const cardSearch = card.getAttribute('data-search') || '';
                    const matchesCategory = activeCategory === 'Todos' || cardCategory === activeCategory;
                    const matchesQuery = !query || cardSearch.includes(query);

                    if (matchesCategory && matchesQuery) {
                        card.style.display = 'flex';
                        visibleCount += 1;
                    } else {
                        card.style.display = 'none';
                    }
                });

                if (resultsCounter) {
                    resultsCounter.textContent = 'Exibindo ' + visibleCount + (visibleCount === 1 ? ' artigo' : ' artigos');
                }
                if (emptyState) {
                    emptyState.classList.toggle('hidden', visibleCount > 0);
                }
            }

            const params = new URLSearchParams(window.location.search);
            const urlCategory = params.get('categoria');
            if (urlCategory && filterButtons.some((b) => b.getAttribute('data-category') === urlCategory)) {
                activeCategory = urlCategory;
            }
            syncFilterButtons();
            applyFilters();

            filterButtons.forEach((btn) => {
                btn.addEventListener('click', () => {
                    activeCategory = btn.getAttribute('data-category') || 'Todos';
                    syncFilterButtons();
                    applyFilters();
                });
            });

            if (searchInput) {
                searchInput.addEventListener('input', applyFilters);
            }

            if (resetFiltersBtn) {
                resetFiltersBtn.addEventListener('click', () => {
                    activeCategory = 'Todos';
                    if (searchInput) searchInput.value = '';
                    syncFilterButtons();
                    applyFilters();
                });
            }
        })();
    </script>
</body>
</html>
`;
}

function renderRecentPublicationsSection(articles) {
  const recent = articles.slice(0, 3);
  const cardsHtml = recent.map((article) => renderArticleCard(article, 'artigos/')).join('\n');

  return `${MARKER_START}
        <!-- ================= PUBLICAÇÕES RECENTES ================= -->
        <section id="artigos" class="py-24 bg-brand-card/20 border-t border-brand-border/30">
            <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div class="text-center max-w-2xl mx-auto mb-14">
                    <span class="text-xs uppercase tracking-[0.25em] text-brand-goldLight font-semibold">Conteúdo Jurídico</span>
                    <h2 class="font-serif text-3xl sm:text-4xl font-bold text-brand-ivory mt-2 mb-4">
                        Publicações Recentes
                    </h2>
                    <p class="text-brand-muted text-sm sm:text-base font-light">
                        Análises informativas sobre gestão preventiva empresarial, Direito Tributário, Trabalhista e orientações previdenciárias.
                    </p>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
${cardsHtml}
                </div>

                <div class="mt-12 text-center">
                    <a href="artigos.html" class="inline-flex items-center px-6 py-3.5 rounded-xl text-xs font-semibold uppercase tracking-wider border border-brand-goldLight text-brand-goldLight hover:bg-brand-gold hover:text-brand-black transition-all duration-300">
                        Ver todos os artigos
                        <svg class="w-3.5 h-3.5 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 8l4 4m0 0l-4 4m4-4H3"></path></svg>
                    </a>
                </div>
            </div>
        </section>
        ${MARKER_END}`;
}

function updateHomePage(articles) {
  if (!fs.existsSync(INDEX_PATH)) {
    throw new Error('Arquivo index.html não encontrado na raiz do projeto.');
  }

  const indexContent = fs.readFileSync(INDEX_PATH, 'utf8');
  const startIdx = indexContent.indexOf(MARKER_START);
  const endIdx = indexContent.indexOf(MARKER_END);

  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(
      `Marcadores ${MARKER_START} e ${MARKER_END} não encontrados corretamente no index.html.`
    );
  }

  const before = indexContent.slice(0, startIdx);
  const after = indexContent.slice(endIdx + MARKER_END.length);
  const sectionBlock = renderRecentPublicationsSection(articles);

  fs.writeFileSync(INDEX_PATH, `${before}${sectionBlock}${after}`, 'utf8');
}

function generateSitemap(articles) {
  const latestDate = articles.length > 0
    ? articles[0].data
    : new Date().toISOString().slice(0, 10);

  const urls = [
    {
      loc: `${SITE_URL}/`,
      lastmod: latestDate,
      changefreq: 'weekly',
      priority: '1.0'
    },
    ...AREA_PAGES.map((area) => ({
      loc: `${SITE_URL}/${area.file}`,
      lastmod: latestDate,
      changefreq: 'monthly',
      priority: '0.9'
    })),
    {
      loc: `${SITE_URL}/artigos.html`,
      lastmod: latestDate,
      changefreq: 'weekly',
      priority: '0.9'
    },
    ...articles.map((article) => ({
      loc: `${SITE_URL}/artigos/${article.slug}.html`,
      lastmod: article.data,
      changefreq: 'monthly',
      priority: '0.8'
    }))
  ];

  const entriesXml = urls
    .map(
      (entry) => `  <url>
    <loc>${escapeXml(entry.loc)}</loc>
    <lastmod>${escapeXml(entry.lastmod)}</lastmod>
    <changefreq>${escapeXml(entry.changefreq)}</changefreq>
    <priority>${escapeXml(entry.priority)}</priority>
  </url>`
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entriesXml}
</urlset>
`;

  fs.writeFileSync(SITEMAP_PATH, xml, 'utf8');
}

function loadDrafts() {
  if (!fs.existsSync(DRAFTS_DIR)) {
    fs.mkdirSync(DRAFTS_DIR, { recursive: true });
    return [];
  }

  const files = fs
    .readdirSync(DRAFTS_DIR)
    .filter((name) => name.toLowerCase().endsWith('.md'))
    .sort();

  const articles = [];
  const seenSlugs = new Set();

  for (const fileName of files) {
    const filePath = path.join(DRAFTS_DIR, fileName);
    const raw = fs.readFileSync(filePath, 'utf8');
    const article = parseFrontmatter(raw, fileName);

    if (seenSlugs.has(article.slug)) {
      throw new Error(`Slug duplicado "${article.slug}" detectado em ${fileName}.`);
    }
    seenSlugs.add(article.slug);
    articles.push(article);
  }

  articles.sort((a, b) => {
    if (b.data !== a.data) return b.data.localeCompare(a.data);
    return a.titulo.localeCompare(b.titulo, 'pt-BR');
  });

  return articles;
}

function syncArticlePages(articles) {
  if (!fs.existsSync(ARTICLES_DIR)) {
    fs.mkdirSync(ARTICLES_DIR, { recursive: true });
  }

  const expectedFiles = new Set(articles.map((article) => `${article.slug}.html`));

  for (const existing of fs.readdirSync(ARTICLES_DIR)) {
    if (existing.toLowerCase().endsWith('.html') && !expectedFiles.has(existing)) {
      fs.unlinkSync(path.join(ARTICLES_DIR, existing));
    }
  }

  for (const article of articles) {
    const html = renderArticlePage(article, articles);
    const outPath = path.join(ARTICLES_DIR, `${article.slug}.html`);
    fs.writeFileSync(outPath, html, 'utf8');
  }
}

function main() {
  const articles = loadDrafts();

  syncArticlePages(articles);
  fs.writeFileSync(ARTICLES_INDEX_PATH, renderArticlesIndexPage(articles), 'utf8');
  updateHomePage(articles);
  generateSitemap(articles);

  console.log(`Processados ${articles.length} artigo(s) com sucesso:`);
  for (const article of articles) {
    console.log(` - artigos/${article.slug}.html (${article.categoria} | ${article.data})`);
  }
  console.log(' - artigos.html atualizado');
  console.log(' - index.html atualizado (seção Publicações Recentes)');
  console.log(' - sitemap.xml atualizado');
}

main();
