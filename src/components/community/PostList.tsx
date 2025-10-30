import React, { useEffect, useMemo, useState } from 'react';
import { PostComposer } from './PostComposer';
import { PostItem } from './PostItem';
import { useCommunityPosts } from '@/hooks/useCommunityPosts';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Image as ImageIcon, FileText, Newspaper, BookOpen } from 'lucide-react';

interface PostListProps {
  communityId: string;
  isMember: boolean;
  isAdmin: boolean;
  showComposer?: boolean;
  onPost?: () => void;
  focusId?: string;
}

export const PostList: React.FC<PostListProps> = ({ communityId, isMember, isAdmin, showComposer = true, onPost, focusId }) => {
  const { user } = useAuth();
  const { posts, loading, createPost, updatePost, deletePost, react } = useCommunityPosts(communityId, true);

  type FilterType = 'all' | 'text' | 'image' | 'blog' | 'newsletter';
  const [filter, setFilter] = useState<FilterType>('all');

  // Initialize filter and initial focus from URL
  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const q = sp.get('postType');
      if (q && ['all','text','image','blog','newsletter'].includes(q)) {
        setFilter(q as FilterType);
      }
      const focus = sp.get('focus');
      if (focus) setTimeout(() => {
        const el = document.getElementById(`post-${focus}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 250);
    } catch { /* noop */ }
  }, []);

  // ...defer focus effect until after normalized is defined below

  // Persist filter to URL (shareable + survives reload)
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('postType', filter);
      window.history.replaceState({}, '', url.toString());
    } catch { /* noop */ }
  }, [filter]);

  const normalized = useMemo(() => {
    return posts.map(p => ({ ...p, post_type: (p.post_type || 'text') as 'text'|'image'|'blog'|'newsletter' }));
  }, [posts]);

  // React to focusId changes while staying on the same page/tab
  useEffect(() => {
    if (!focusId) return;
    const el = document.getElementById(`post-${focusId}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [focusId, normalized.length]);

  const counts = useMemo(() => {
    const c = { all: normalized.length, text: 0, image: 0, blog: 0, newsletter: 0 } as Record<FilterType, number>;
    normalized.forEach(p => { c[p.post_type as FilterType] += 1; });
    return c;
  }, [normalized]);

  const grouped = useMemo(() => {
    return {
      text: normalized.filter(p => p.post_type === 'text'),
      image: normalized.filter(p => p.post_type === 'image'),
      blog: normalized.filter(p => p.post_type === 'blog'),
      newsletter: normalized.filter(p => p.post_type === 'newsletter'),
    } as Record<'text'|'image'|'blog'|'newsletter', typeof normalized>;
  }, [normalized]);

  const toRender = useMemo(() => {
    if (filter === 'all') return normalized;
    return normalized.filter(p => p.post_type === filter);
  }, [normalized, filter]);

  return (
    <div className="space-y-4 animate-in fade-in-50 slide-in-from-bottom-2" aria-label="Community posts section">
      {isMember && showComposer && (
        <div className="rounded-xl border border-muted bg-card/50 p-4 animate-in fade-in-50">
          <PostComposer onSubmit={async (c, opts) => { await createPost(c, opts); onPost?.(); }} />
        </div>
      )}
      {loading && <div className="text-sm text-muted-foreground">Loading posts...</div>}

      {!loading && (
        <div className="flex flex-wrap gap-2 items-center" role="tablist" aria-label="Filter posts by type">
          {([
            { key: 'all', label: 'All' },
            { key: 'text', label: 'Texts', icon: FileText },
            { key: 'image', label: 'Images', icon: ImageIcon },
            { key: 'blog', label: 'Travel Blogs', icon: BookOpen },
            { key: 'newsletter', label: 'Newsletters', icon: Newspaper },
          ] as Array<{ key: FilterType; label: string; icon?: React.ComponentType<any> }>).map(t => {
            const Icon = t.icon;
            return (
              <Button
                key={t.key}
                variant={filter === t.key ? 'default' : 'outline'}
                size="sm"
                onClick={() => setFilter(t.key)}
                aria-selected={filter === t.key}
                role="tab"
                className="flex items-center gap-1"
              >
                {Icon && <Icon className="h-3.5 w-3.5" />}
                <span>{t.label}</span>
                <span className="ml-2 rounded-full border px-1.5 py-0.5 text-[10px] leading-none bg-background/60">
                  {counts[t.key] || 0}
                </span>
              </Button>
            );
          })}
        </div>
      )}

      {!loading && normalized.length === 0 && (
        <div className="text-sm text-muted-foreground">No posts yet.</div>
      )}

      {/* When All is selected, show segregated sections */}
      {!loading && filter === 'all' && normalized.length > 0 && (
        <div className="space-y-6">
          {(['text','image','blog','newsletter'] as Array<Exclude<FilterType,'all'>>).map(type => (
            grouped[type].length ? (
              <div key={type} className="space-y-3 animate-in fade-in-50" aria-label={`${type} posts`}>
                <div className="text-sm font-semibold flex items-center gap-2">
                  <span className="bg-gradient-to-r from-teal-600 to-orange-500 bg-clip-text text-transparent">
                    {type === 'text' && 'Texts'}
                    {type === 'image' && 'Images'}
                    {type === 'blog' && 'Travel Blogs'}
                    {type === 'newsletter' && 'Newsletters'}
                  </span>
                  <span className="rounded-full border px-2 py-0.5 text-[10px] text-muted-foreground">{grouped[type].length}</span>
                </div>
                <div className="space-y-4">
                  {grouped[type].map((p, idx) => (
                    <div id={`post-${p.id}`} key={p.id} className="animate-in fade-in-50 slide-in-from-bottom-2" style={{ animationDelay: `${idx * 40}ms` }}>
                      <PostItem
                        post={p}
                        onReact={(id, r) => react(id, r)}
                        onDelete={(id) => deletePost(id)}
                        onUpdate={(id, c) => updatePost(id, c)}
                        canModerate={isAdmin}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : null
          ))}
        </div>
      )}

      {/* When a specific filter is selected, render matching posts */}
      {!loading && filter !== 'all' && toRender.length > 0 && (
        <div className="space-y-4">
          {toRender.map((p, idx) => (
            <div id={`post-${p.id}`} key={p.id} className="animate-in fade-in-50 slide-in-from-bottom-2" style={{ animationDelay: `${idx * 40}ms` }}>
              <PostItem
                post={p}
                onReact={(id, r) => react(id, r)}
                onDelete={(id) => deletePost(id)}
                onUpdate={(id, c) => updatePost(id, c)}
                canModerate={isAdmin}
              />
            </div>
          ))}
        </div>
      )}

      {!loading && filter !== 'all' && toRender.length === 0 && (
        <div className="text-sm text-muted-foreground">No {filter} posts yet.</div>
      )}
    </div>
  );
};
