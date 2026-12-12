'use client';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/**
 * Render markdown dengan aman: raw HTML TIDAK dirender (react-markdown default menolak HTML),
 * link eksternal dibuka di tab baru dengan rel noopener/noreferrer, dan protokol berbahaya diblokir.
 */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="prose-cy">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        urlTransform={(url) => (/^(https?:|mailto:|\/|#)/i.test(url) ? url : '')}
        components={{
          a: ({ href, children }) => (
            <a href={href} target={href?.startsWith('/') ? undefined : '_blank'} rel="noopener noreferrer nofollow">
              {children}
            </a>
          ),
          img: ({ alt }) => <span className="text-cy-dim">[gambar: {alt}]</span>,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
