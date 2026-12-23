import { TIERS, getTier } from '../../../../config/tiers.js'

// Extracted from AdminUserDetail.jsx (round 3): one section of the page, with the data it needs passed in as props.
export default function TierSection({ notify, sec, setClientVip, setUserTier, settings, targetUser, userId }) {
  return (
    <div className={sec('account')}>
      <div className="panel u-mb-16">
        <div className="panel-head"><h3>Tier</h3></div>
        <div style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <select
            value={targetUser.tier || ''}
            onChange={(e) => {
              const newTierId = e.target.value || null
              setUserTier(userId, newTierId)
              const newTier = newTierId ? getTier(newTierId) : null
              notify(
                userId,
                'tier_changed',
                'Tier updated',
                newTier ? `Your account was moved to ${newTier.name}.` : 'Your tier assignment was removed.',
                { tierId: newTierId }
              )
            }} className="u-x14kgx4"
          >
            <option value="">No tier assigned</option>
            {TIERS.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
          {targetUser.flaggedForReview && (
            <span className="status-pill status-pending">Flagged — large account, needs manual review</span>
          )}
        </div>
        {settings.showVipTiers && (
          <div style={{ padding: '0 20px 16px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <label className="u-fs-13_c-text-secondary">VIP status:</label>
            <select
              value={targetUser.vipUnlocked || ''}
              onChange={(e) => {
                const vipTierId = e.target.value || null
                setClientVip(userId, vipTierId)
                const vipTier = vipTierId ? getTier(vipTierId) : null
                notify(
                  userId,
                  'tier_changed',
                  vipTier ? `${vipTier.name} unlocked` : 'VIP access removed',
                  vipTier
                    ? `${vipTier.name} is now available on your Sessions page.`
                    : 'VIP tier access was removed from your account.',
                  { vipTierId }
                )
              }} className="u-x14kgx4"
            >
              <option value="">None</option>
              <option value="mini_vip">Mini VIP ($10–$99)</option>
              <option value="major_vip">Major VIP ($25,001+)</option>
            </select>
            <span className="u-fs-12_c-text-muted">
              Unlocking a VIP tier here adds it as a selectable option on this client's own Sessions page. You can also start a VIP session for them directly below without unlocking it.
            </span>
          </div>
        )}
      </div>

      </div>
  )
}
