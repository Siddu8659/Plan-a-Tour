export interface Community {
  id: string;
  name: string;
  description: string | null;
  creator_id: string;
  created_at: string;
}

export interface CommunityMember {
  id: string;
  community_id: string;
  user_id: string;
  role: 'admin' | 'member';
  joined_at: string;
  // Optionally augmented with profile info client-side
  profile?: {
    name?: string | null;
    profile_picture_url?: string | null;
  };
}

export interface CommunityPost {
  id: string;
  community_id: string;
  user_id: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface CommunityComment {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  created_at: string;
}
