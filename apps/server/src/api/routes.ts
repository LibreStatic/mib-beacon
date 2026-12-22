/** The complete `/api/v1` route table. */
import { adminRoutes, type AdminRouteDependencies } from './routes-admin';
import { authRoutes, type AuthRouteDependencies } from './routes-auth';
import { engineRoutes, type EngineRouteDependencies } from './routes-engine';
import type { ApiRoute } from './router';

export type ApiRouteDependencies = AdminRouteDependencies &
  AuthRouteDependencies &
  EngineRouteDependencies;

export function apiRoutes(deps: ApiRouteDependencies): ApiRoute[] {
  return [...authRoutes(deps), ...adminRoutes(deps), ...engineRoutes(deps)];
}
