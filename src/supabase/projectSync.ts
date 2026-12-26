import {
  clearProjectDeletion,
  listProjectDeletions,
  listProjects,
  markProjectDeleted,
  saveProject,
} from '../db/indexedDb';
import type { StudioProject } from '../types/studio';
import { supabaseClient } from '../lib/supabase';

interface CloudProjectRow {
  project_id: string;
  payload: unknown;
  updated_at: string;
  deleted_at: string | null;
}

function getClient() {
  if (!supabaseClient) throw new Error('Supabase n’est pas configuré.');
  return supabaseClient;
}

function parseProject(row: CloudProjectRow): StudioProject {
  if (
    !row.payload ||
    typeof row.payload !== 'object' ||
    !('id' in row.payload) ||
    row.payload.id !== row.project_id
  ) {
    throw new Error(`Le projet distant « ${row.project_id} » est invalide.`);
  }
  return row.payload as StudioProject;
}

async function upsertCloudProject(
  ownerId: string,
  project: StudioProject,
  deletedAt: number | null = null,
  updatedAt = project.updatedAt || Date.now()
) {
  const { error } = await getClient()
    .from('studio_projects')
    .upsert(
      {
        owner_id: ownerId,
        project_id: project.id,
        payload: project,
        updated_at: new Date(updatedAt).toISOString(),
        deleted_at: deletedAt === null ? null : new Date(deletedAt).toISOString(),
      },
      { onConflict: 'owner_id,project_id' }
    );
  if (error) throw error;
}

export async function pushProjectToCloud(ownerId: string, project: StudioProject) {
  await upsertCloudProject(ownerId, project);
}

export async function syncProjectsWithCloud(ownerId: string): Promise<StudioProject[]> {
  const client = getClient();
  const [localProjects, localDeletions] = await Promise.all([
    listProjects(ownerId),
    listProjectDeletions(ownerId),
  ]);
  const { data, error } = await client
    .from('studio_projects')
    .select('project_id,payload,updated_at,deleted_at')
    .eq('owner_id', ownerId);
  if (error) throw error;

  const remoteRows = (data || []) as CloudProjectRow[];
  const remoteById = new Map(remoteRows.map((row) => [row.project_id, row]));
  const localById = new Map(localProjects.map((project) => [project.id, project]));
  const deletedLocally = new Set<string>();

  for (const deletion of localDeletions) {
    const remote = remoteById.get(deletion.projectId);
    if (!remote) {
      await clearProjectDeletion(deletion.projectId, ownerId);
      continue;
    }
    const remoteUpdatedAt = Date.parse(remote.updated_at) || 0;
    const remoteDeletedAt = remote.deleted_at ? Date.parse(remote.deleted_at) || 0 : 0;
    if (deletion.deletedAt >= Math.max(remoteUpdatedAt, remoteDeletedAt)) {
      if (!remote.deleted_at || deletion.deletedAt > remoteDeletedAt) {
        await upsertCloudProject(
          ownerId,
          parseProject(remote),
          deletion.deletedAt,
          remoteUpdatedAt
        );
      }
      deletedLocally.add(deletion.projectId);
      localById.delete(deletion.projectId);
      await clearProjectDeletion(deletion.projectId, ownerId);
    } else if (remote.deleted_at) {
      await markProjectDeleted(
        deletion.projectId,
        ownerId,
        remoteDeletedAt
      );
      await clearProjectDeletion(deletion.projectId, ownerId);
      localById.delete(deletion.projectId);
    } else {
      const project = {
        ...parseProject(remote),
        updatedAt: remoteUpdatedAt,
      };
      await saveProject(project, ownerId);
      localById.set(project.id, project);
    }
  }

  for (const remote of remoteRows) {
    if (deletedLocally.has(remote.project_id)) continue;
    const local = localById.get(remote.project_id);
    const remoteUpdatedAt = Date.parse(remote.updated_at) || 0;
    const remoteDeletedAt = remote.deleted_at ? Date.parse(remote.deleted_at) || 0 : 0;
    if (remote.deleted_at) {
      if (local && local.updatedAt > remoteDeletedAt) {
        await upsertCloudProject(ownerId, local);
      } else {
        await markProjectDeleted(remote.project_id, ownerId, remoteDeletedAt);
        await clearProjectDeletion(remote.project_id, ownerId);
        localById.delete(remote.project_id);
      }
      continue;
    }

    const remoteProject = {
      ...parseProject(remote),
      updatedAt: remoteUpdatedAt,
    };
    if (local && local.updatedAt > remoteUpdatedAt) {
      await upsertCloudProject(ownerId, local);
    } else {
      await saveProject(remoteProject, ownerId);
      localById.set(remoteProject.id, remoteProject);
    }
  }

  const remoteIds = new Set(remoteRows.map((row) => row.project_id));
  for (const local of localById.values()) {
    if (!remoteIds.has(local.id)) await upsertCloudProject(ownerId, local);
  }
  return listProjects(ownerId);
}
