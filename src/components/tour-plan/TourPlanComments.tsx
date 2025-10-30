
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { MessageCircle, Send, Reply, ChevronDown, ChevronUp } from 'lucide-react';
import { Tables } from '@/integrations/supabase/types';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';

type Comment = Tables<'tour_plan_comments'> & {
  profiles?: Tables<'profiles'>;
  replies?: Comment[];
};

interface TourPlanCommentsProps {
  tourPlanId: string;
}

const TourPlanComments: React.FC<TourPlanCommentsProps> = ({ tourPlanId }) => {
  const { user } = useAuth();
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState('');
  const [expandedComments, setExpandedComments] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchComments();
  }, [tourPlanId]);

  const fetchComments = async () => {
    setLoading(true);
    try {
      // Fetch all comments and replies
      const { data, error } = await supabase
        .from('tour_plan_comments')
        .select(`
          *,
          profiles (*)
        `)
        .eq('tour_plan_id', tourPlanId)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching comments:', error);
        return;
      }

      // Group comments and replies
      const commentsMap = new Map<string, Comment>();
      const mainComments: Comment[] = [];

      // First pass: create all comment objects
      data?.forEach(comment => {
        const commentWithReplies = { ...comment, replies: [] };
        commentsMap.set(comment.id, commentWithReplies);
        
        if (!comment.parent_comment_id) {
          mainComments.push(commentWithReplies);
        }
      });

      // Second pass: attach replies to their parents
      data?.forEach(comment => {
        if (comment.parent_comment_id) {
          const parent = commentsMap.get(comment.parent_comment_id);
          if (parent) {
            parent.replies = parent.replies || [];
            parent.replies.push(commentsMap.get(comment.id)!);
          }
        }
      });

      // Sort replies by creation date (oldest first for better conversation flow)
      mainComments.forEach(comment => {
        if (comment.replies) {
          comment.replies.sort((a, b) => new Date(a.created_at || '').getTime() - new Date(b.created_at || '').getTime());
        }
      });

      setComments(mainComments);
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!user) {
      toast.error('Please sign in to comment');
      return;
    }

    if (!newComment.trim()) {
      toast.error('Please enter a comment');
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase
        .from('tour_plan_comments')
        .insert({
          tour_plan_id: tourPlanId,
          user_id: user.id,
          content: newComment.trim()
        });

      if (error) {
        console.error('Error posting comment:', error);
        toast.error('Failed to post comment');
        return;
      }

      setNewComment('');
      toast.success('Comment posted successfully!');
      fetchComments();
    } catch (error) {
      console.error('Error:', error);
      toast.error('Failed to post comment');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitReply = async (parentCommentId: string) => {
    if (!user) {
      toast.error('Please sign in to reply');
      return;
    }

    if (!replyContent.trim()) {
      toast.error('Please enter a reply');
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase
        .from('tour_plan_comments')
        .insert({
          tour_plan_id: tourPlanId,
          user_id: user.id,
          content: replyContent.trim(),
          parent_comment_id: parentCommentId
        });

      if (error) {
        console.error('Error posting reply:', error);
        toast.error('Failed to post reply');
        return;
      }

      setReplyContent('');
      setReplyingTo(null);
      toast.success('Reply posted successfully!');
      fetchComments();
    } catch (error) {
      console.error('Error:', error);
      toast.error('Failed to post reply');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleReplies = (commentId: string) => {
    const newExpanded = new Set(expandedComments);
    if (newExpanded.has(commentId)) {
      newExpanded.delete(commentId);
    } else {
      newExpanded.add(commentId);
    }
    setExpandedComments(newExpanded);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const renderComment = (comment: Comment, isReply = false) => (
    <div key={comment.id} className={`${isReply ? 'ml-8 mt-4 border-l-2 border-gray-200 pl-4' : ''}`}>
      <div className="flex space-x-3 p-4 bg-gray-50 rounded-lg">
        <div className="flex-shrink-0">
          <div className="w-8 h-8 bg-gradient-to-r from-teal-600 to-orange-500 rounded-full flex items-center justify-center">
            <span className="text-white font-semibold text-xs">
              {comment.profiles?.name?.charAt(0).toUpperCase() || 'U'}
            </span>
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center space-x-2 mb-1">
            <span className="font-medium text-gray-900">
              {comment.profiles?.name || 'Anonymous User'}
            </span>
            <span className="text-sm text-gray-500">
              {formatDate(comment.created_at || '')}
            </span>
          </div>
          <p className="text-gray-700 text-sm leading-relaxed mb-2">{comment.content}</p>
          
          {!isReply && (
            <div className="flex items-center space-x-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setReplyingTo(replyingTo === comment.id ? null : comment.id)}
                className="text-xs text-gray-600 hover:text-gray-800"
              >
                <Reply className="h-3 w-3 mr-1" />
                Reply
              </Button>
              
              {comment.replies && comment.replies.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => toggleReplies(comment.id)}
                  className="text-xs text-gray-600 hover:text-gray-800"
                >
                  {expandedComments.has(comment.id) ? (
                    <ChevronUp className="h-3 w-3 mr-1" />
                  ) : (
                    <ChevronDown className="h-3 w-3 mr-1" />
                  )}
                  {comment.replies.length} {comment.replies.length === 1 ? 'reply' : 'replies'}
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Reply Form */}
      {replyingTo === comment.id && user && (
        <div className="mt-3 ml-11">
          <Textarea
            placeholder="Write a reply..."
            value={replyContent}
            onChange={(e) => setReplyContent(e.target.value)}
            rows={2}
            className="resize-none text-sm"
          />
          <div className="flex space-x-2 mt-2">
            <Button 
              size="sm"
              onClick={() => handleSubmitReply(comment.id)}
              disabled={submitting || !replyContent.trim()}
            >
              <Send className="h-3 w-3 mr-1" />
              {submitting ? 'Posting...' : 'Reply'}
            </Button>
            <Button 
              variant="outline"
              size="sm"
              onClick={() => {
                setReplyingTo(null);
                setReplyContent('');
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Replies */}
      {comment.replies && comment.replies.length > 0 && expandedComments.has(comment.id) && (
        <div className="mt-4">
          {comment.replies.map(reply => renderComment(reply, true))}
        </div>
      )}
    </div>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center space-x-2">
          <MessageCircle className="h-5 w-5" />
          <span>Comments ({comments.length})</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Comment Form */}
        {user ? (
          <form onSubmit={handleSubmitComment} className="space-y-4">
            <Textarea
              placeholder="Share your thoughts about this travel plan..."
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              rows={3}
              className="resize-none"
            />
            <Button 
              type="submit" 
              disabled={submitting || !newComment.trim()}
              className="w-full sm:w-auto"
            >
              <Send className="h-4 w-4 mr-2" />
              {submitting ? 'Posting...' : 'Post Comment'}
            </Button>
          </form>
        ) : (
          <div className="text-center py-4 bg-gray-50 rounded-lg">
            <p className="text-gray-600">Please sign in to leave a comment</p>
          </div>
        )}

        {/* Comments List */}
        <div className="space-y-4">
          {loading ? (
            <div className="text-center py-4">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-teal-600 mx-auto"></div>
            </div>
          ) : comments.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <MessageCircle className="h-12 w-12 mx-auto mb-4 text-gray-300" />
              <p>No comments yet. Be the first to share your thoughts!</p>
            </div>
          ) : (
            comments.map(comment => renderComment(comment))
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default TourPlanComments;
