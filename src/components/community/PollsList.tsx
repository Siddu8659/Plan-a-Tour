import React, { useEffect, useState } from 'react';
import { useCommunityPolls } from '@/hooks/useCommunityPolls';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAuth } from '@/hooks/useAuth';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { MoreVertical } from 'lucide-react';

interface Props {
  communityId: string;
  isMember: boolean;
  isAdmin?: boolean;
  focusId?: string;
}

export const PollsList: React.FC<Props> = ({ communityId, isMember, isAdmin, focusId }) => {
  const { user } = useAuth();
  const { polls, loading, createPoll, updatePoll, vote, deletePoll } = useCommunityPolls(communityId, true);

  // Create Poll state
  const [openCreate, setOpenCreate] = useState(false);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [allowMultiple, setAllowMultiple] = useState(false);

  // Edit state
  const [editingPollId, setEditingPollId] = useState<string | null>(null);
  const [editQuestion, setEditQuestion] = useState('');
  const [editAllowMultiple, setEditAllowMultiple] = useState(false);
  const [editOptions, setEditOptions] = useState<Array<{ id?: string; option_text: string }>>([]);

  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const focus = sp.get('focus');
      if (focus) {
        setTimeout(() => {
          const el = document.getElementById(`poll-${focus}`);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 300);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!focusId) return;
    const el = document.getElementById(`poll-${focusId}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [focusId, polls.length]);

  const handleCreate = async () => {
    const trimmedOptions = options.map(o => o.trim()).filter(Boolean);
    if (!question.trim() || trimmedOptions.length < 2) return;
    await createPoll(question.trim(), trimmedOptions, allowMultiple, null);
    setQuestion('');
    setOptions(['', '']);
    setAllowMultiple(false);
    setOpenCreate(false);
  };

  return (
    <div className="space-y-4">
      {isMember && (
        <div className="flex justify-end">
          <Dialog open={openCreate} onOpenChange={setOpenCreate}>
            <DialogTrigger asChild>
              <Button>Create Poll</Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>Create a Poll</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <Input placeholder="Your question" value={question} onChange={e => setQuestion(e.target.value)} />
                {options.map((opt, idx) => (
                  <div key={idx} className="flex gap-2">
                    <Input placeholder={`Option ${idx + 1}`} value={opt} onChange={e => setOptions(prev => prev.map((o,i) => i===idx ? e.target.value : o))} />
                    {options.length > 2 && (
                      <Button variant="outline" onClick={() => setOptions(prev => prev.filter((_,i) => i!==idx))}>Remove</Button>
                    )}
                  </div>
                ))}
                <div className="flex items-center justify-between">
                  <Button variant="outline" onClick={() => setOptions(prev => [...prev, ''])}>Add option</Button>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={allowMultiple} onChange={e => setAllowMultiple(e.target.checked)} />
                    Allow multiple selections
                  </label>
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setOpenCreate(false)}>Cancel</Button>
                  <Button onClick={handleCreate}>Create</Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      )}

      {loading && (
        <div className="text-sm text-muted-foreground">Loading polls…</div>
      )}

      {!loading && polls.map(p => (
        <Card id={`poll-${p.id}`} key={p.id} className="border-muted">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <Avatar className="h-8 w-8">
                  <AvatarImage src={p.author?.profile_picture_url || undefined} />
                  <AvatarFallback>{p.author?.name?.charAt(0) || 'U'}</AvatarFallback>
                </Avatar>
                <div>
                  <div className="font-medium">{p.author?.name || p.user_id.slice(0,8)}</div>
                  <div className="text-sm">
                    {editingPollId === p.id ? (
                      <Input value={editQuestion} onChange={e => setEditQuestion(e.target.value)} />
                    ) : (
                      p.question
                    )}
                  </div>
                </div>
              </div>
              {(isAdmin || p.user_id === user?.id) && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-40">
                    {editingPollId !== p.id ? (
                      <DropdownMenuItem onSelect={() => {
                        setEditingPollId(p.id);
                        setEditQuestion(p.question);
                        setEditAllowMultiple(p.allow_multiple);
                        setEditOptions(p.options.map(o => ({ id: o.id, option_text: o.option_text })));
                      }}>Edit</DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem onSelect={async () => {
                        const existingIds = p.options.map(o => o.id);
                        const toUpdate = editOptions.filter(o => o.id && p.options.find(po => po.id === o.id && po.option_text !== o.option_text)) as Array<{ id: string; option_text: string }>;
                        const toAdd = editOptions.filter(o => !o.id).map(o => o.option_text).filter(Boolean);
                        const toDelete = existingIds.filter(id => !editOptions.find(o => o.id === id));
                        await updatePoll(p.id, { question: editQuestion, allow_multiple: editAllowMultiple }, { toAdd, toUpdate, toDelete });
                        setEditingPollId(null);
                      }}>Save</DropdownMenuItem>
                    )}
                    {editingPollId === p.id && <DropdownMenuItem onSelect={() => setEditingPollId(null)}>Cancel</DropdownMenuItem>}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="text-red-600 focus:text-red-600" onSelect={() => deletePoll(p.id)}>Delete</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>

            <div className="space-y-2">
              {(editingPollId === p.id ? editOptions : p.options).map((opt, idx) => {
                const total = p.options.reduce((acc, o) => acc + o.votes, 0) || 1;
                const votes = (opt as any).votes || 0;
                const pct = Math.round((votes / total) * 100);
                return (
                  editingPollId === p.id ? (
                    <div key={(opt as any).id || `new-${idx}`} className="flex gap-2">
                      <Input value={opt.option_text} onChange={e => setEditOptions(prev => prev.map((o, i) => i === idx ? { ...o, option_text: e.target.value } : o))} />
                      <Button variant="outline" size="sm" onClick={() => setEditOptions(prev => prev.filter((_, i) => i !== idx))}>Remove</Button>
                    </div>
                  ) : (
                    <button key={(opt as any).id} className={`w-full text-left border rounded-md p-2 hover:bg-muted/60 transition ${(opt as any).myVote ? 'border-primary' : ''}`} onClick={() => vote(p.id, (opt as any).id, p.allow_multiple)}>
                      <div className="flex items-center justify-between text-sm">
                        <span>{opt.option_text}</span>
                        <span className="text-muted-foreground">{votes} • {pct}%</span>
                      </div>
                      <div className="h-1.5 mt-1 rounded bg-muted">
                        <div className="h-full rounded bg-gradient-to-r from-teal-600 to-orange-500" style={{ width: `${pct}%` }} />
                      </div>
                    </button>
                  )
                );
              })}
              {editingPollId === p.id && (
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setEditOptions(prev => [...prev, { option_text: '' }])}>Add option</Button>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={editAllowMultiple} onChange={e => setEditAllowMultiple(e.target.checked)} />
                    Allow multiple selections
                  </label>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};

export default PollsList;
