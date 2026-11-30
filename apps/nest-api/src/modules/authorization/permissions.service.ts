import { ForbiddenException, Injectable, OnModuleInit } from '@nestjs/common';

import type { MembershipRecord } from '@/database/schema';

import type { PermissionCode } from './permission-codes';
import { PermissionsRepository } from './permissions.repository';

/**
 * Role permissions are platform-wide and change only through migrations and seeds, so they are
 * loaded once at boot. Anything that writes `role_permissions` at runtime must call
 * `refreshCache()`; the long TTL is only a backstop for other API instances (audit S-37, S-44).
 */
@Injectable()
export class PermissionsService implements OnModuleInit {
	private rolePermissions = new Map<string, ReadonlySet<PermissionCode>>();
	private cacheLoadedAt = 0;
	private readonly cacheTtlMs = 10 * 60_000;

	constructor(private readonly permissionsRepository: PermissionsRepository) {}

	async onModuleInit(): Promise<void> {
		await this.refreshCache();
	}

	async ensureCacheFresh(): Promise<void> {
		if (Date.now() - this.cacheLoadedAt < this.cacheTtlMs) {
			return;
		}
		await this.refreshCache();
	}

	async refreshCache(): Promise<void> {
		const map = await this.permissionsRepository.loadRolePermissionMap();
		this.rolePermissions = new Map(
			[...map.entries()].map(([role, codes]) => [role, codes as ReadonlySet<PermissionCode>]),
		);
		this.cacheLoadedAt = Date.now();
	}

	listCatalog() {
		return this.permissionsRepository.listPermissions();
	}

	getPermissionsForRole(role: MembershipRecord['role']): readonly PermissionCode[] {
		return [...(this.rolePermissions.get(role) ?? [])];
	}

	getPermissionsForRoles(roles: readonly MembershipRecord['role'][]): readonly PermissionCode[] {
		const merged = new Set<PermissionCode>();
		for (const role of roles) {
			for (const permission of this.getPermissionsForRole(role)) {
				merged.add(permission);
			}
		}
		return [...merged];
	}

	hasPermission(role: MembershipRecord['role'], permission: PermissionCode): boolean {
		return this.rolePermissions.get(role)?.has(permission) ?? false;
	}

	hasEveryPermission(role: MembershipRecord['role'], required: readonly PermissionCode[]): boolean {
		if (required.length === 0) return true;
		const granted = this.rolePermissions.get(role);
		if (!granted) return false;
		return required.every((permission) => granted.has(permission));
	}

	requirePermission(role: MembershipRecord['role'], permission: PermissionCode): void {
		if (!this.hasPermission(role, permission)) {
			throw permissionDenied();
		}
	}
}

export function permissionDenied(): ForbiddenException {
	return new ForbiddenException({
		code: 'PERMISSION_DENIED',
		message: 'You do not have permission to perform this action',
	});
}
