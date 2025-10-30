import React, { useState } from 'react';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';

interface PostComposerProps {
  onSubmit: (content: string, options?: { post_type?: 'text'|'image'|'blog'|'newsletter'; title?: string; media_urls?: string[] }) => Promise<void> | void;
  disabled?: boolean;
}

export const PostComposer: React.FC<PostComposerProps> = ({ onSubmit, disabled }) => {
  const [value, setValue] = useState('');
  const [title, setTitle] = useState('');
  const [type, setType] = useState<'text'|'image'|'blog'|'newsletter'>('text');
  const [mediaUrls, setMediaUrls] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const fileRef = React.useRef<HTMLInputElement | null>(null);
  const { toast } = useToast();
  const [uploading, setUploading] = useState(false);
  const { user } = useAuth();

  const handle = async () => {
    const hasText = !!value.trim();
    const hasImages = mediaUrls.length > 0;
    const needsTitle = (type === 'blog' || type === 'newsletter');
    if (needsTitle && !title.trim()) return;
    if (!hasText && !hasImages) return;
    setSubmitting(true);
    try {
      await onSubmit(value, { post_type: type, title: title.trim() || undefined, media_urls: mediaUrls });
      setValue(''); setTitle(''); setMediaUrls([]); setType('text');
    } finally { setSubmitting(false); }
  };

  const onPickImage = () => fileRef.current?.click();
  const onFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files; if (!files || !files.length) return;
    // Lazy import supabase client to avoid circulars
    const { supabase } = await import('@/integrations/supabase/client');
    const uploaded: string[] = [];
    try {
      setUploading(true);
      for (const f of Array.from(files)) {
        const ext = f.name.split('.').pop();
        const uid = user?.id || 'anon';
        const path = `community-posts/${uid}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
        const { error } = await supabase.storage.from('images').upload(path, f, { upsert: false });
        if (error) {
          toast({ title: 'Image upload failed', description: error.message || 'Storage denied or bucket missing', variant: 'destructive' });
          continue;
        }
        const { data } = supabase.storage.from('images').getPublicUrl(path);
        if (data?.publicUrl) uploaded.push(data.publicUrl);
      }
      if (uploaded.length === 0) {
        toast({ title: 'No images added', description: 'Uploads failed or were blocked', variant: 'destructive' });
      }
      setMediaUrls(prev => [...prev, ...uploaded]);
      // If images selected, switch to image type automatically
      if (uploaded.length) setType('image');
    } finally {
      setUploading(false);
      // reset input to allow re-selecting the same file name
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <Card className="p-4 space-y-3 shadow-sm hover:shadow-md transition-shadow duration-200 animate-in fade-in slide-in-from-bottom-2" aria-label="Create post">
      <div className="flex flex-wrap gap-2 items-center">
        <Select value={type} onValueChange={(v) => setType(v as any)}>
          <SelectTrigger className="h-9 w-[160px]">
            <SelectValue placeholder="Post type" />
          </SelectTrigger>
          <SelectContent align="start" className="animate-in fade-in zoom-in-95">
            <SelectItem value="text">Text</SelectItem>
            <SelectItem value="image">Image</SelectItem>
            <SelectItem value="blog">Travel Blog</SelectItem>
            <SelectItem value="newsletter">Newsletter</SelectItem>
          </SelectContent>
        </Select>
        {(type === 'blog' || type === 'newsletter') && (
          <input
            className="border rounded-md px-3 py-2 text-sm flex-1 min-w-[200px] focus:outline-none focus:ring-2 focus:ring-teal-600/40 focus:border-teal-600/50 transition"
            placeholder="Title"
            value={title}
            onChange={e => setTitle(e.target.value)}
          />
        )}
        <input ref={fileRef} type="file" accept="image/*" className="hidden" multiple onChange={onFiles} />
        <Button variant="outline" size="sm" onClick={onPickImage} disabled={disabled || submitting || uploading} className="transition-transform active:scale-[0.98]">
          {uploading ? 'Uploading…' : 'Add Images'}
        </Button>
      </div>
      {!!mediaUrls.length && (
        <div className="flex gap-2 flex-wrap">
          {mediaUrls.map((u, i) => (
            <div key={i} className="relative rounded-md overflow-hidden ring-1 ring-border/60 hover:ring-teal-500/60 transition animate-in fade-in zoom-in-95">
              <img src={u} alt="upload" className="h-16 w-16 object-cover" />
            </div>
          ))}
        </div>
      )}
      <Textarea
        value={value}
        onChange={e => setValue(e.target.value)}
        placeholder={type === 'image' ? 'Say something about your images...' : (type === 'blog' ? 'Write your travel blog...' : (type === 'newsletter' ? 'Write your newsletter...' : 'Share something with the community...'))}
        aria-label="Post content"
        className="min-h-[96px] resize-y rounded-md border-input focus-visible:ring-teal-600/40 focus-visible:border-teal-600/50 transition placeholder:text-muted-foreground/80"
        disabled={disabled || submitting}
      />
      <div className="flex justify-end">
        <Button onClick={handle} disabled={disabled || submitting || (((type==='blog' || type==='newsletter') && !title.trim()) || (!value.trim() && mediaUrls.length===0))} aria-label="Publish post" className="bg-gradient-to-r from-teal-600 to-orange-500 hover:from-teal-700 hover:to-orange-600">
          {submitting ? 'Posting...' : 'Post'}
        </Button>
      </div>
    </Card>
  );
};
