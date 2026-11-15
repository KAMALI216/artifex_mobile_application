import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
} from 'react-native';
import { COLORS } from '../theme/colors';
import { SPACING, RADIUS } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { speechService } from '../services/speech';
import { ModerationItem, UserReport, ArtisanVerificationItem } from '../types/api';

interface AdminDashboardProps {
  verifications: ArtisanVerificationItem[];
  moderationItems: ModerationItem[];
  userReports: UserReport[];
  onApproveArtisan: (artisanId: string) => Promise<void> | void;
  onRejectArtisan: (artisanId: string) => Promise<void> | void;
  onApproveModeration: (itemId: string) => Promise<void> | void;
  onRejectModeration: (itemId: string) => Promise<void> | void;
  onResolveReport: (reportId: string) => Promise<void> | void;
  onExportUserData?: (userId: string) => Promise<void> | void;
  onPurgeUserData?: (userId: string) => Promise<void> | void;
}

type AdminTab = 'verifications' | 'moderation' | 'reports' | 'dpdp';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  verifications,
  moderationItems,
  userReports,
  onApproveArtisan,
  onRejectArtisan,
  onApproveModeration,
  onRejectModeration,
  onResolveReport,
  onExportUserData,
  onPurgeUserData,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('verifications');
  const [dpdpUserId, setDpdpUserId] = useState('');
  const [dpdpStatus, setDpdpStatus] = useState<string | null>(null);

  const handleTabChange = (tab: AdminTab) => {
    speechService.triggerHaptic('light');
    setActiveTab(tab);
  };

  const handleExport = async () => {
    if (!dpdpUserId.trim() || !onExportUserData) return;
    speechService.triggerHaptic('medium');
    setDpdpStatus('Initiating DPDP export archive...');
    try {
      await onExportUserData(dpdpUserId.trim());
      setDpdpStatus(`Export completed for user ${dpdpUserId}`);
    } catch {
      setDpdpStatus('Export failed');
    }
  };

  const handlePurge = async () => {
    if (!dpdpUserId.trim() || !onPurgeUserData) return;
    speechService.triggerHaptic('warning');
    setDpdpStatus('Initiating permanent DPDP user purge...');
    try {
      await onPurgeUserData(dpdpUserId.trim());
      setDpdpStatus(`Purged all database records & storage files for ${dpdpUserId}`);
    } catch {
      setDpdpStatus('Purge failed');
    }
  };

  return (
    <View style={styles.container} testID="admin-dashboard-container">
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Admin Control Center</Text>
        <Text style={styles.subtitle}>Superuser Moderation, Verification & Compliance</Text>
      </View>

      {/* Tabs */}
      <View style={styles.tabsRow}>
        <TouchableOpacity
          testID="admin-tab-verifications"
          style={[styles.tab, activeTab === 'verifications' && styles.tabActive]}
          onPress={() => handleTabChange('verifications')}
        >
          <Text style={[styles.tabText, activeTab === 'verifications' && styles.tabTextActive]}>
            Artisans ({verifications.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          testID="admin-tab-moderation"
          style={[styles.tab, activeTab === 'moderation' && styles.tabActive]}
          onPress={() => handleTabChange('moderation')}
        >
          <Text style={[styles.tabText, activeTab === 'moderation' && styles.tabTextActive]}>
            Moderation ({moderationItems.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          testID="admin-tab-reports"
          style={[styles.tab, activeTab === 'reports' && styles.tabActive]}
          onPress={() => handleTabChange('reports')}
        >
          <Text style={[styles.tabText, activeTab === 'reports' && styles.tabTextActive]}>
            Reports ({userReports.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          testID="admin-tab-dpdp"
          style={[styles.tab, activeTab === 'dpdp' && styles.tabActive]}
          onPress={() => handleTabChange('dpdp')}
        >
          <Text style={[styles.tabText, activeTab === 'dpdp' && styles.tabTextActive]}>
            DPDP
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.tabContent} contentContainerStyle={styles.scrollContent}>
        {/* 1. Artisan Verifications */}
        {activeTab === 'verifications' && (
          <View>
            {verifications.length === 0 ? (
              <Text style={styles.emptyText}>No pending artisan verification requests.</Text>
            ) : (
              verifications.map((item) => (
                <View
                  key={item.artisan_id}
                  testID={`verification-item-${item.artisan_id}`}
                  style={styles.card}
                >
                  <Text style={styles.cardTitle}>{item.business_name}</Text>
                  <Text style={styles.cardMeta}>
                    📍 {item.district}, {item.state} • Categories: {item.craft_categories.join(', ')}
                  </Text>
                  {item.id_document_url && (
                    <Text style={styles.linkText}>📄 ID Document Attached</Text>
                  )}
                  <View style={styles.cardActions}>
                    <TouchableOpacity
                      testID={`reject-artisan-${item.artisan_id}`}
                      style={styles.rejectBtn}
                      onPress={() => onRejectArtisan(item.artisan_id)}
                    >
                      <Text style={styles.rejectText}>Reject</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      testID={`approve-artisan-${item.artisan_id}`}
                      style={styles.approveBtn}
                      onPress={() => onApproveArtisan(item.artisan_id)}
                    >
                      <Text style={styles.approveText}>Approve & Verify</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </View>
        )}

        {/* 2. Automated Moderation Queue */}
        {activeTab === 'moderation' && (
          <View>
            {moderationItems.length === 0 ? (
              <Text style={styles.emptyText}>Moderation queue is empty.</Text>
            ) : (
              moderationItems.map((item) => (
                <View
                  key={item.id}
                  testID={`moderation-item-${item.id}`}
                  style={styles.card}
                >
                  <View style={styles.badgeRow}>
                    <View style={styles.flagBadge}>
                      <Text style={styles.flagText}>
                        🚩 {item.flag_type.toUpperCase().replace('_', ' ')}
                      </Text>
                    </View>
                    <Text style={styles.cardMeta}>Type: {item.content_type}</Text>
                  </View>
                  <Text style={styles.reasonText}>{item.reason || 'Flagged by automated pipeline'}</Text>
                  {item.score !== undefined && (
                    <Text style={styles.scoreText}>Confidence / Metric Score: {item.score.toFixed(3)}</Text>
                  )}
                  <View style={styles.cardActions}>
                    <TouchableOpacity
                      testID={`reject-moderation-${item.id}`}
                      style={styles.rejectBtn}
                      onPress={() => onRejectModeration(item.id)}
                    >
                      <Text style={styles.rejectText}>Reject / Takedown</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      testID={`approve-moderation-${item.id}`}
                      style={styles.approveBtn}
                      onPress={() => onApproveModeration(item.id)}
                    >
                      <Text style={styles.approveText}>Dismiss / Approve</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </View>
        )}

        {/* 3. User Reports Queue */}
        {activeTab === 'reports' && (
          <View>
            {userReports.length === 0 ? (
              <Text style={styles.emptyText}>No user safety reports pending.</Text>
            ) : (
              userReports.map((report) => (
                <View
                  key={report.id}
                  testID={`user-report-item-${report.id}`}
                  style={styles.card}
                >
                  <Text style={styles.cardTitle}>Report #{report.id.substring(0, 8)}</Text>
                  <Text style={styles.cardMeta}>
                    Reported user: {report.reported_id}
                  </Text>
                  <Text style={styles.reasonText}>Reason: {report.reason}</Text>
                  <View style={styles.cardActions}>
                    <TouchableOpacity
                      testID={`resolve-report-${report.id}`}
                      style={styles.approveBtn}
                      onPress={() => onResolveReport(report.id)}
                    >
                      <Text style={styles.approveText}>Resolve & Action</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </View>
        )}

        {/* 4. DPDP User Data Compliance */}
        {activeTab === 'dpdp' && (
          <View style={styles.dpdpContainer} testID="dpdp-compliance-panel">
            <Text style={styles.dpdpHeading}>DPDP 2023 Compliance Panel</Text>
            <Text style={styles.dpdpDesc}>
              Fulfill user Right to Access (Export) and Right to Erasure (Purge) under the Digital Personal Data Protection Act.
            </Text>

            <Text style={styles.inputLabel}>Target User ID (UUID)</Text>
            <TextInput
              testID="dpdp-user-id-input"
              style={styles.input}
              value={dpdpUserId}
              onChangeText={setDpdpUserId}
              placeholder="e.g. 22222222-2222-2222-2222-222222222201"
              placeholderTextColor={COLORS.textMuted}
            />

            <View style={styles.dpdpButtonsRow}>
              <TouchableOpacity
                testID="dpdp-export-btn"
                style={styles.exportBtn}
                onPress={handleExport}
              >
                <Text style={styles.exportText}>📦 Export User Archive</Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="dpdp-purge-btn"
                style={styles.purgeBtn}
                onPress={handlePurge}
              >
                <Text style={styles.purgeText}>🗑️ Purge User Data</Text>
              </TouchableOpacity>
            </View>

            {dpdpStatus && (
              <View testID="dpdp-status-message" style={styles.statusBox}>
                <Text style={styles.statusText}>{dpdpStatus}</Text>
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.cream,
  },
  header: {
    padding: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.creamBorder,
  },
  title: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.creamBorder,
  },
  tab: {
    flex: 1,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: {
    borderBottomColor: COLORS.primary,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  tabTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  tabContent: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.md,
  },
  emptyText: {
    textAlign: 'center',
    color: COLORS.textMuted,
    marginTop: SPACING.xl,
    fontSize: 13,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    marginBottom: SPACING.sm,
  },
  cardTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  cardMeta: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  linkText: {
    fontSize: 12,
    color: COLORS.aiTealDark,
    fontWeight: '600',
    marginTop: 4,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginBottom: 4,
  },
  flagBadge: {
    backgroundColor: COLORS.actionRedLight,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  flagText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.actionRed,
  },
  reasonText: {
    fontSize: 12,
    color: COLORS.textPrimary,
    marginTop: 4,
  },
  scoreText: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  cardActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: SPACING.xs,
    marginTop: SPACING.sm,
  },
  rejectBtn: {
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.actionRed,
  },
  rejectText: {
    fontSize: 12,
    color: COLORS.actionRed,
    fontWeight: '600',
  },
  approveBtn: {
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.actionGreen,
  },
  approveText: {
    fontSize: 12,
    color: COLORS.textInverse,
    fontWeight: '700',
  },
  dpdpContainer: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
  },
  dpdpHeading: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
  },
  dpdpDesc: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 18,
    marginBottom: SPACING.md,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginBottom: 4,
  },
  input: {
    backgroundColor: COLORS.creamSurface,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
    borderRadius: RADIUS.sm,
    padding: SPACING.xs,
    fontSize: 13,
    marginBottom: SPACING.md,
  },
  dpdpButtonsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  exportBtn: {
    flex: 1,
    backgroundColor: COLORS.aiTeal,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
  },
  exportText: {
    color: COLORS.textInverse,
    fontWeight: '700',
    fontSize: 12,
  },
  purgeBtn: {
    flex: 1,
    backgroundColor: COLORS.actionRed,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
  },
  purgeText: {
    color: COLORS.textInverse,
    fontWeight: '700',
    fontSize: 12,
  },
  statusBox: {
    marginTop: SPACING.md,
    backgroundColor: COLORS.creamSurface,
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.creamBorder,
  },
  statusText: {
    fontSize: 12,
    color: COLORS.textPrimary,
  },
});
