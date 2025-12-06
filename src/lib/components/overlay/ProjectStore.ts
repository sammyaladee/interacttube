import { writable } from 'svelte/store';
import type { Project } from '$lib/types/project';
import { overlays } from './OverlayStore.ts';

export const projects = writable<Project[]>([]);

// Save current project
export function saveProject(projectId: string, videoUrl: string) {
  overlays.subscribe($overlays => {
    const project = {
      id: projectId,
      videoUrl,
      overlays: JSON.parse(JSON.stringify($overlays)) // deep copy
    };
    projects.update(arr => {
      const index = arr.findIndex(p => p.id === projectId);
      if (index !== -1) arr[index] = project;
      else arr.push(project);
      return arr;
    });
  })();
}

// Load project
export function loadProject(projectId: string) {
  const project = getProject(projectId);
  if (!project) return null;

  overlays.set(JSON.parse(JSON.stringify(project.overlays)));
  return project;
}

export function getProject(projectId: string) {
  let proj = null;
  projects.subscribe($projects => {
    proj = $projects.find(p => p.id === projectId) || null;
  })();
  return proj;
}

export function loadUserProjects() {
  let allProjects: Project[] = [];
  projects.subscribe($projects => {
    allProjects = $projects;
  })();
  return allProjects;
}
