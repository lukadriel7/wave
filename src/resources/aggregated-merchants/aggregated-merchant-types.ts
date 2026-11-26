import type { PaginatedResponse, Timestamp } from '../../core/types/common.js';

/**
 * Documented aggregated merchant business types.
 */
export type BusinessType = 'fintech' | 'other';

/**
 * Documented aggregated merchant fee structures.
 */
export type FeeStructure = 'one_percent' | 'one_fifty_bps' | 'two_percent';

/**
 * Request body for creating or updating an aggregated merchant.
 */
export interface AggregatedMerchantRequest {
  /** Unique merchant name, up to 255 characters. */
  readonly name: string;
  /** Asserted business type. */
  readonly business_type: BusinessType;
  /** Description of the business. */
  readonly business_description: string;
  /** Business registration information, up to 255 characters. */
  readonly business_registration_identifier?: string;
  /** Free-form business sector, up to 255 characters. */
  readonly business_sector?: string;
  /** Website URL, up to 2083 characters. */
  readonly website_url?: string;
  /** Name of the business manager. */
  readonly manager_name?: string;
}

/**
 * An aggregated merchant returned by the API.
 */
export interface AggregatedMerchant {
  /** Unique identifier, up to 20 characters. */
  readonly id: string;
  /** Merchant name. */
  readonly name: string;
  /** Asserted business type. */
  readonly business_type: BusinessType;
  /** Description of the business. */
  readonly business_description: string;
  /** Fee structure used for payouts. */
  readonly payout_fee_structure_name: FeeStructure;
  /** Fee structure used for checkouts. */
  readonly checkout_fee_structure_name: FeeStructure;
  /** Whether Wave locked further updates to this merchant. */
  readonly is_locked: boolean;
  /** When the merchant was created. */
  readonly when_created: Timestamp;
  /**
   * Business registration identifier.
   *
   * Wave's response table names this field `business_registration_id`, while its examples return
   * `business_registration_identifier`. Both are typed as optional so either shape is accepted.
   */
  readonly business_registration_id?: string;
  /**
   * Business registration identifier as returned by Wave's examples.
   *
   * @see business_registration_id
   */
  readonly business_registration_identifier?: string;
  /** Free-form business sector; can be `null` when not provided. */
  readonly business_sector?: string | null;
  /** Website URL, when provided. */
  readonly website_url?: string;
  /** Business manager name, when provided. */
  readonly manager_name?: string;
}

/**
 * Cursor-paginated aggregated merchant response.
 */
export type AggregatedMerchantsPage = PaginatedResponse<AggregatedMerchant>;

/**
 * Query parameters for `GET /v1/aggregated_merchants`.
 */
export interface ListAggregatedMerchantsQuery {
  /** Maximum number of items to retrieve. */
  readonly first?: number;
  /** Opaque cursor from the previous page. */
  readonly after?: string;
}
