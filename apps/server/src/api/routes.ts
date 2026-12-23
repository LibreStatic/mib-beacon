/** The complete `/api/v1` route table. */
import { adminRoutes, type AdminRouteDependencies } from './routes-admin';
import { authRoutes, type AuthRouteDependencies } from './routes-auth';
import { backupRoutes, type BackupRouteDependencies } from './routes-backup';
import { engineRoutes, type EngineRouteDependencies } from './routes-engine';
import type { ApiRoute } from './router';

export type ApiRouteDependencies = AdminRouteDependencies &
  AuthRouteDependencies &
  EngineRouteDependencies &
  BackupRouteDependencies;

export function apiRoutes(deps: ApiRouteDependencies): ApiRoute[] {
  return [
    ...authRoutes(deps),
    ...adminRoutes(deps),
    ...backupRoutes(deps),
    ...engineRoutes(deps),
  ];
}
