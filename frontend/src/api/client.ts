export interface User {
  id: number;
  name: string;
  email: string;
  role: 'admin' | 'manager' | 'member' | 'user';
  department: string | null;
}

export interface DocumentVersion {
  id: string;
  version_number: number;
  original_filename: string;
  mime_type: string;
  file_size: number;
  sha256_hash: string;
  change_summary: string | null;
  created_at: string;
  uploader?: { id: number; name: string };
}

export interface DmsDocument {
  id: string;
  reference_code: string;
  folder_id: string | null;
  owner_id: number;
  current_version_id: string;
  title: string;
  description: string | null;
  status: 'draft' | 'pending_approval' | 'approved' | 'archived';
  tags: string[];
  can_manage?: boolean;
  last_viewed_at?: string;
  created_at: string;
  updated_at: string;
  owner?: { id: number; name: string; email: string };
  folder?: { id: string; name: string } | null;
  current_version?: DocumentVersion;
  versions?: DocumentVersion[];
}

export interface Folder {
  id: string;
  parent_id: string | null;
  name: string;
  department: string | null;
  can_manage?: boolean;
  documents_count?: number;
  children_count?: number;
}

export interface AuditEntry {
  id: string;
  actor_id: number | null;
  action: string;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
}

export interface ResourcePermissionGrant {
  id: string;
  resource_type: 'folder' | 'document';
  resource_id: string;
  grantee_type: 'user' | 'department';
  grantee_id: string;
  grantee_label: string;
  grantee_meta: string | null;
  access_level: 'view' | 'manage';
  created_at: string;
}

export function formatBytes(bytes?: number): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, idx)).toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

class ApiClient {
  private getToken(): string | null {
    return localStorage.getItem('dms_token');
  }

  setToken(token: string | null) {
    if (token) localStorage.setItem('dms_token', token);
    else localStorage.removeItem('dms_token');
  }

  async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const headers = new Headers(options.headers || {});
    headers.set('Accept', 'application/json');

    const token = this.getToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);

    if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const res = await fetch(`/api${path}`, { ...options, headers });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      const firstErr =
        data?.errors ? (Object.values(data.errors).flat()[0] as string) : null;
      throw new Error(firstErr || data?.message || `HTTP ${res.status}`);
    }

    return data as T;
  }
}

export const api = new ApiClient();
