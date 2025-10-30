import React, { useEffect, useMemo, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ReactionBar } from './ReactionBar';
import { useCommunityComments } from '@/hooks/useCommunityComments';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { format, formatDistanceToNow } from 'date-fns';
import { useAuth } from '@/hooks/useAuth';
import { Image as ImageIcon, FileText, Newspaper, BookOpen, MoreVertical } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

interface PostItemProps {
  post: any;
  onReact: (id: string, reaction: any) => void;
  onDelete: (id: string) => void;
  onUpdate: (id: string, content: string) => void;
  canModerate: boolean;
}

export const PostItem: React.FC<PostItemProps> = ({ post, onReact, onDelete, onUpdate, canModerate }) => {
  const { user } = useAuth();
  const [showComments, setShowComments] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(post.content);
  const { comments, addComment, deleteComment, react: reactComment } = useCommunityComments(showComments ? post.id : null, showComments);
  const [commentValue, setCommentValue] = useState('');
  const [addingComment, setAddingComment] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const touchStartX = React.useRef<number | null>(null);
  const touchStartY = React.useRef<number | null>(null);
  const touchThreshold = 40; // px
  // Ticker to refresh relative time displays
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Parse timestamps from Supabase: if string lacks timezone, assume UTC
  const parseTs = (ts: string | Date | null | undefined): Date => {
    if (!ts) return new Date(NaN);
    if (ts instanceof Date) return ts;
    const s = String(ts);
    const hasTZ = /[zZ]|[+-]\d\d:?\d\d$/.test(s);
    return new Date(hasTZ ? s : s.replace(' ', 'T') + 'Z');
  };

  // Normalize media URLs to an array if possible
  let mediaUrls: string[] = [];
  if (Array.isArray(post.media_urls)) {
    mediaUrls = post.media_urls as string[];
  } else if (typeof post.media_urls === 'string') {
    try {
      const parsed = JSON.parse(post.media_urls);
      if (Array.isArray(parsed)) mediaUrls = parsed;
    } catch (_) {
      // ignore
    }
  }

  // Preload adjacent images when lightbox is open
  const adjacentUrls = useMemo(() => {
    if (!lightboxOpen || mediaUrls.length === 0) return [] as string[];
    const prev = mediaUrls[(lightboxIndex - 1 + mediaUrls.length) % mediaUrls.length];
    const next = mediaUrls[(lightboxIndex + 1) % mediaUrls.length];
    return Array.from(new Set([prev, next].filter(Boolean)));
  }, [lightboxOpen, lightboxIndex, mediaUrls]);

  useEffect(() => {
    const imgs: HTMLImageElement[] = [];
    adjacentUrls.forEach((u) => {
      const img = new Image();
      img.src = u;
      imgs.push(img);
    });
    return () => { imgs.splice(0, imgs.length); };
  }, [adjacentUrls]);

  // Keyboard navigation for lightbox
  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setLightboxOpen(false); }
      else if (e.key === 'ArrowRight') { setLightboxIndex((i) => (i + 1) % mediaUrls.length); }
      else if (e.key === 'ArrowLeft') { setLightboxIndex((i) => (i - 1 + mediaUrls.length) % mediaUrls.length); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxOpen, mediaUrls.length]);

  const initials = (post.author?.name || 'U').slice(0,2).toUpperCase();
  const postType = (post.post_type || 'text') as 'text'|'image'|'blog'|'newsletter';

  const typeInfo = useMemo(() => {
    switch (postType) {
      case 'image':
        return { label: 'Images', chipClass: 'border-teal-600/20 bg-teal-600/10 text-teal-700 dark:text-teal-300', Icon: ImageIcon };
      case 'blog':
        return { label: 'Travel Blog', chipClass: 'border-indigo-600/20 bg-indigo-600/10 text-indigo-700 dark:text-indigo-300', Icon: BookOpen };
      case 'newsletter':
        return { label: 'Newsletter', chipClass: 'border-orange-500/20 bg-orange-500/10 text-orange-700 dark:text-orange-300', Icon: Newspaper };
      default:
        return { label: 'Text', chipClass: 'border-muted bg-muted/40 text-foreground/80', Icon: FileText };
    }
  }, [postType]);

  const saveEdit = () => {
    if (editValue.trim() && editValue.trim() !== post.content) onUpdate(post.id, editValue.trim());
    setEditing(false);
  };

  const submitComment = async () => {
    if (!commentValue.trim()) return;
    setAddingComment(true);
    try { await addComment(commentValue); setCommentValue(''); } finally { setAddingComment(false); }
  };

  const renderComments = (nodes: any[], depth = 0) => {
    return (
      <div className="space-y-3 mt-3" aria-label="Comments list">
        {nodes.map(n => {
          const initialsC = (n.author?.name || 'U').slice(0,2).toUpperCase();
          return (
            <div key={n.id} className="pl-2 border-l border-muted">
              <div className="flex items-start gap-2">
                <Avatar className="h-7 w-7"><AvatarImage src={n.author?.profile_picture_url || undefined} /><AvatarFallback>{initialsC}</AvatarFallback></Avatar>
                <div className="flex-1">
                  <div className="text-sm font-medium flex items-center gap-2">
                    <span>{n.author?.name || 'Unknown'}</span>
                    {(() => {
                      const cd = parseTs(n.created_at);
                      const abs = format(cd, 'PP p');
                      const rel = formatDistanceToNow(cd, { addSuffix: true });
                      return <span className="text-xs text-muted-foreground" title={abs}>{rel}</span>;
                    })()}
                  </div>
                  <div className="text-sm whitespace-pre-wrap mt-0.5">{n.content}</div>
                  <div className="mt-1 flex items-center gap-2">
                    <ReactionBar reactions={n.reactions} myReaction={n.myReaction} onReact={(r) => reactComment(n.id, r as any)} compact />
                    {(n.user_id === user?.id || canModerate) && (
                      <Button variant="ghost" size="sm" onClick={() => deleteComment(n.id)} aria-label="Delete comment" className="text-xs h-6 px-2">Delete</Button>
                    )}
                    <Button variant="ghost" size="sm" onClick={() => setCommentValue(`@${n.author?.name || ''} `)} aria-label="Reply" className="text-xs h-6 px-2">Reply</Button>
                  </div>
                  {n.children?.length ? renderComments(n.children, depth + 1) : null}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <Card className="p-4 space-y-3 rounded-xl border border-muted bg-card/50 hover:border-primary/40 hover:shadow-md transition duration-200 animate-in fade-in-50 slide-in-from-bottom-2" role="article" aria-label="Community post">
      <div className="flex items-start gap-3">
        <Avatar className="h-10 w-10"><AvatarImage src={post.author?.profile_picture_url || undefined} /><AvatarFallback>{initials}</AvatarFallback></Avatar>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium truncate max-w-[160px]">{post.author?.name || 'Unknown'}</span>
            {(() => {
              const created = parseTs(post.created_at);
              const abs = format(created, 'PP p');
              const rel = formatDistanceToNow(created, { addSuffix: true });
              return <span className="text-xs text-muted-foreground" title={rel}>{abs}</span>;
            })()}
            {post.updated_at && (() => {
              const updated = parseTs(post.updated_at);
              const abs = format(updated, 'PP p');
              const rel = formatDistanceToNow(updated, { addSuffix: true });
              return <span className="text-xs text-muted-foreground italic" title={`Edited ${abs} (${rel})`}>edited</span>;
            })()}
            <span className={`ml-auto flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border ${typeInfo.chipClass}`}>
              <typeInfo.Icon className="h-3.5 w-3.5" /> {typeInfo.label}
            </span>
          </div>
          <div className="mt-1 text-[0.95rem] whitespace-pre-wrap leading-relaxed">
            {editing ? (
              <div className="space-y-2">
                <Textarea value={editValue} onChange={e => setEditValue(e.target.value)} className="min-h-[80px]" />
                <div className="flex gap-2">
                  <Button size="sm" onClick={saveEdit} disabled={!editValue.trim()}>Save</Button>
                  <Button size="sm" variant="secondary" onClick={() => { setEditing(false); setEditValue(post.content); }}>Cancel</Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {(postType === 'blog' || postType === 'newsletter') && post.title && (
                  <div className="text-base font-semibold bg-gradient-to-r from-teal-600 to-orange-500 bg-clip-text text-transparent animate-in fade-in-50">
                    {post.title}
                  </div>
                )}
                {post.content && String(post.content).trim().length > 0 && (
                  <div className="prose prose-sm dark:prose-invert max-w-none animate-in fade-in-50">
                    {post.content}
                  </div>
                )}
                {(postType === 'image' || mediaUrls.length > 0) && mediaUrls.length > 0 && (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-2 pt-1">
                    {mediaUrls.map((u: string, i: number) => (
                      <button
                        key={i}
                        type="button"
                        className="group focus:outline-none animate-in fade-in-50 zoom-in-95"
                        style={{ animationDelay: `${i * 60}ms` }}
                        onClick={() => { setLightboxIndex(i); setLightboxOpen(true); }}
                        aria-label={`Open image ${i + 1}`}
                      >
                        <img src={u} alt={`post media ${i + 1}`} className="rounded-lg w-full h-40 object-cover group-hover:opacity-90" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        {(post.user_id === user?.id || canModerate) && !editing && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Post actions">
                <MoreVertical className="h-5 w-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              {post.user_id === user?.id && (
                <DropdownMenuItem onSelect={() => setEditing(true)}>Edit</DropdownMenuItem>
              )}
              {(post.user_id === user?.id) && <DropdownMenuSeparator />}
              <DropdownMenuItem className="text-red-600 focus:text-red-600" onSelect={() => onDelete(post.id)}>Delete</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <ReactionBar reactions={post.reactions} myReaction={post.myReaction} onReact={(r) => onReact(post.id, r)} />
        <Button variant="ghost" size="sm" onClick={() => setShowComments(v => !v)} aria-expanded={showComments} aria-controls={`comments-${post.id}`}>{showComments ? 'Hide' : 'Show'} Comments ({post.comments_count || 0})</Button>
      </div>
      {showComments && (
        <div id={`comments-${post.id}`} className="border-t pt-3 space-y-3" aria-live="polite">
          <div className="flex gap-2">
            <Textarea
              value={commentValue}
              onChange={e => setCommentValue(e.target.value)}
              placeholder="Add a comment"
              className="min-h-[60px]"
            />
            <Button onClick={submitComment} disabled={!commentValue.trim() || addingComment} aria-label="Submit comment" className="self-start mt-1">{addingComment ? '...' : 'Send'}</Button>
          </div>
          {renderComments(comments)}
        </div>
      )}
      {/* Lightbox Dialog for images */}
      <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
        <DialogContent className="max-w-5xl bg-background border rounded-lg p-2 sm:p-4 shadow-lg">
          {mediaUrls.length > 0 && (
            <div className="relative">
              <div className="text-center text-xs text-muted-foreground pb-2">
                {post.title ? (
                  <span>
                    {post.title} • {lightboxIndex + 1}/{mediaUrls.length}
                  </span>
                ) : (
                  <span>{lightboxIndex + 1}/{mediaUrls.length}</span>
                )}
              </div>
              <img
                src={mediaUrls[lightboxIndex]}
                alt={`post media full ${lightboxIndex + 1}`}
                className="max-h-[70vh] w-auto max-w-full object-contain mx-auto select-none"
                onTouchStart={(e) => {
                  const t = e.touches[0];
                  touchStartX.current = t.clientX;
                  touchStartY.current = t.clientY;
                }}
                onTouchMove={(e) => {
                  // prevent vertical scroll from blocking swipe if horizontal movement dominates
                  if (touchStartX.current == null || touchStartY.current == null) return;
                  const dx = e.touches[0].clientX - touchStartX.current;
                  const dy = e.touches[0].clientY - touchStartY.current;
                  if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 10) {
                    e.preventDefault();
                  }
                }}
                onTouchEnd={(e) => {
                  if (touchStartX.current == null || touchStartY.current == null) return;
                  const t = e.changedTouches[0];
                  const dx = t.clientX - touchStartX.current;
                  const dy = t.clientY - touchStartY.current;
                  if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > touchThreshold) {
                    if (dx < 0) setLightboxIndex((i) => (i + 1) % mediaUrls.length);
                    else setLightboxIndex((i) => (i - 1 + mediaUrls.length) % mediaUrls.length);
                  }
                  touchStartX.current = null;
                  touchStartY.current = null;
                }}
              />
              {/* Thumbnails */}
              {mediaUrls.length > 1 && (
                <div className="mt-3 flex items-center justify-center gap-2 overflow-x-auto px-2">
                  {mediaUrls.map((u, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setLightboxIndex(i)}
                      className={`h-14 w-14 shrink-0 rounded border ${i === lightboxIndex ? 'ring-2 ring-primary' : 'opacity-80 hover:opacity-100'}`}
                      aria-label={`Thumbnail ${i + 1}`}
                    >
                      <img src={u} alt={`thumbnail ${i + 1}`} className="h-full w-full object-cover rounded" />
                    </button>
                  ))}
                </div>
              )}
              {mediaUrls.length > 1 && (
                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 flex justify-between px-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setLightboxIndex((lightboxIndex - 1 + mediaUrls.length) % mediaUrls.length)}
                    aria-label="Previous image"
                  >
                    Prev
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setLightboxIndex((lightboxIndex + 1) % mediaUrls.length)}
                    aria-label="Next image"
                  >
                    Next
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
};
