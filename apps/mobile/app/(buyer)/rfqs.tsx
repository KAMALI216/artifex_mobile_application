import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  Alert,
  ScrollView,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { formatCurrency } from '@/i18n/formatters';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { Button } from '@/components/Button';
import { supabase } from '@/services/supabase';
import { RfqBuilder, RfqDraftData } from '@/components/RfqBuilder';
import { UserAvatar } from '@/components/UserAvatar';

interface RFQItem {
  id: string;
  rfqNumber: string;
  title: string;
  cluster: string;
  quantity: number;
  targetBudget: number;
  quotesReceived: number;
  status: 'open' | 'quoted' | 'accepted' | 'closed';
  createdAt: string;
  neededBy?: string;
  spec?: {
    cluster?: string;
    delivery_location?: string;
    specifications?: string;
    category_name?: string;
    lead_time_days?: number;
    [key: string]: any;
  };
}

interface RFQQuoteItem {
  id: string;
  rfqId: string;
  artisanId: string;
  artisanName: string;
  artisanCluster: string;
  artisanAvatarUrl?: string | null;
  unitPrice: number;
  totalPrice: number;
  qty: number;
  leadTimeDays: number;
  note: string;
  status: 'submitted' | 'accepted' | 'rejected';
  createdAt: string;
}

export default function BuyerRFQsScreen() {
  const { t } = useTranslation(['buyer', 'common']);
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage) || 'en';
  const user = useAuthStore((state) => state.user);
  const isGuest = useAuthStore((state) => state.isGuest);

  const params = useLocalSearchParams<{
    rfqId?: string;
    createRfq?: string;
    productId?: string;
    title?: string;
    description?: string;
    imageUrl?: string;
    categoryName?: string;
    cluster?: string;
    quantity?: string;
    targetPrice?: string;
  }>();

  const [rfqs, setRfqs] = useState<RFQItem[]>([]);
  const [loading, setLoading] = useState<boolean>(!isGuest);
  const [showCreateModal, setShowCreateModal] = useState(params.createRfq === 'true');
  const [isSubmittingRfq, setIsSubmittingRfq] = useState(false);

  const initialRfqData: Partial<RfqDraftData> | undefined = (params.createRfq === 'true' || params.title) ? {
    title: params.title || undefined,
    specifications: params.description || undefined,
    quantity: params.quantity ? parseInt(params.quantity, 10) : undefined,
    targetPrice: params.targetPrice ? parseFloat(params.targetPrice) : undefined,
    categoryName: params.categoryName || undefined,
    cluster: params.cluster || undefined,
    referenceImageUri: params.imageUrl || undefined,
  } : undefined;

  useEffect(() => {
    if (params.createRfq === 'true') {
      setShowCreateModal(true);
    }
  }, [params.createRfq]);

  // Quotes Modal State
  const [selectedRfqDetail, setSelectedRfqDetail] = useState<RFQItem | null>(null);
  const [quotesList, setQuotesList] = useState<RFQQuoteItem[]>([]);
  const [loadingQuotes, setLoadingQuotes] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  const fetchBuyerRFQs = useCallback(async () => {
    if (isGuest) {
      setRfqs([]);
      setLoading(false);
      return;
    }

    const userId = user?.id;
    if (!userId) {
      setRfqs([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('rfqs')
        .select(`
          id,
          title,
          qty,
          target_price,
          needed_by,
          spec,
          status,
          created_at,
          category:categories(name, slug),
          rfq_quotes(id)
        `)
        .eq('buyer_id', userId)
        .order('created_at', { ascending: false });

      if (error) {
        console.warn('Buyer RFQs fetch note:', error.message);
        setRfqs([]);
      } else if (data && data.length > 0) {
        const mapped: RFQItem[] = data.map((row: any) => {
          const catObj = Array.isArray(row.category) ? row.category[0] : row.category;
          const catName = typeof catObj?.name === 'object' ? catObj?.name?.en : catObj?.name;
          const clusterName = row.spec?.cluster || (catName ? `${catName} Cluster` : 'Artisan Cluster');
          const quotesCount = Array.isArray(row.rfq_quotes) ? row.rfq_quotes.length : 0;

          let mappedStatus: RFQItem['status'] = row.status || 'open';
          if (row.status === 'open' && quotesCount > 0) mappedStatus = 'quoted';

          return {
            id: row.id,
            rfqNumber: `#RFQ-${row.id.substring(0, 6).toUpperCase()}`,
            title: row.title || 'Wholesale Request for Quotation',
            cluster: clusterName,
            quantity: Number(row.qty) || 1,
            targetBudget: Number(row.target_price) || 0,
            quotesReceived: quotesCount,
            status: mappedStatus,
            createdAt: row.created_at ? new Date(row.created_at).toLocaleDateString() : 'Recent',
            neededBy: row.needed_by || undefined,
            spec: row.spec,
          };
        });

        setRfqs(mapped);

        // If navigated with rfqId, open detail modal directly
        if (params.rfqId) {
          const target = mapped.find((r) => r.id === params.rfqId);
          if (target) {
            handleOpenRfqQuotes(target);
          }
        }
      } else {
        setRfqs([]);
      }
    } catch (err) {
      console.warn('Error fetching RFQs:', err);
      setRfqs([]);
    } finally {
      setLoading(false);
    }
  }, [user?.id, isGuest, params.rfqId]);

  useEffect(() => {
    fetchBuyerRFQs();

    if (!user?.id || isGuest) return;

    // Clean up any stale existing RFQ channels for this buyer before creating a fresh subscription
    const existingRfqChannels = supabase
      .getChannels()
      .filter((ch) => ch.topic.includes(`buyer_rfqs:${user.id}`));
    existingRfqChannels.forEach((ch) => {
      try {
        supabase.removeChannel(ch);
      } catch {
        // Safe channel teardown
      }
    });

    const rfqChannelName = `buyer_rfqs:${user.id}:${Date.now()}`;
    const channel = supabase
      .channel(rfqChannelName)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rfqs', filter: `buyer_id=eq.${user.id}` },
        () => fetchBuyerRFQs()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rfq_quotes' },
        () => {
          fetchBuyerRFQs();
          if (selectedRfqDetail) {
            fetchQuotesForRfq(selectedRfqDetail.id);
          }
        }
      )
      .subscribe();

    return () => {
      try {
        supabase.removeChannel(channel);
      } catch {
        // Safe teardown
      }
    };
  }, [fetchBuyerRFQs, user?.id, isGuest, selectedRfqDetail?.id]);

  // Fetch quotations for a specific RFQ
  const fetchQuotesForRfq = async (rfqId: string) => {
    setLoadingQuotes(true);
    try {
      const { data, error } = await supabase
        .from('rfq_quotes')
        .select(`
          id,
          rfq_id,
          artisan_id,
          unit_price,
          qty,
          lead_time_days,
          note,
          status,
          created_at,
          artisan:profiles!rfq_quotes_artisan_id_fkey(
            id,
            full_name,
            state,
            district,
            avatar_url,
            artisan_profile:artisan_profiles(craft_cluster, craft_type)
          )
        `)
        .eq('rfq_id', rfqId)
        .order('created_at', { ascending: false });

      if (!error && data) {
        const mapped: RFQQuoteItem[] = data.map((q: any) => {
          const art = Array.isArray(q.artisan) ? q.artisan[0] : q.artisan;
          const artProf = Array.isArray(art?.artisan_profile) ? art?.artisan_profile[0] : art?.artisan_profile;
          const uPrice = Number(q.unit_price) || 0;
          const qQty = Number(q.qty) || 1;

          return {
            id: q.id,
            rfqId: q.rfq_id,
            artisanId: q.artisan_id,
            artisanName: art?.full_name || 'GI Master Artisan',
            artisanCluster: artProf?.craft_cluster || `${art?.district || ''}, ${art?.state || 'India'}`,
            artisanAvatarUrl: art?.avatar_url || null,
            unitPrice: uPrice,
            totalPrice: uPrice * qQty,
            qty: qQty,
            leadTimeDays: Number(q.lead_time_days) || 14,
            note: q.note || 'Ready to produce authentic handicraft items.',
            status: q.status || 'submitted',
            createdAt: q.created_at ? new Date(q.created_at).toLocaleDateString() : 'Recent',
          };
        });
        setQuotesList(mapped);
      } else {
        setQuotesList([]);
      }
    } catch (err) {
      console.warn('Error fetching RFQ quotes:', err);
    } finally {
      setLoadingQuotes(false);
    }
  };

  const handleOpenRfqQuotes = (item: RFQItem) => {
    speechService.triggerHaptic('light');
    setSelectedRfqDetail(item);
    fetchQuotesForRfq(item.id);
  };

  // Accept a quotation
  const handleAcceptQuote = async (quote: RFQQuoteItem) => {
    speechService.triggerHaptic('success');
    setActionLoadingId(quote.id);
    try {
      // 1. Mark selected quote as accepted
      const { error: quoteErr } = await supabase
        .from('rfq_quotes')
        .update({ status: 'accepted', updated_at: new Date().toISOString() })
        .eq('id', quote.id);

      if (quoteErr) throw quoteErr;

      // 2. Mark other quotes for this RFQ as rejected
      await supabase
        .from('rfq_quotes')
        .update({ status: 'rejected', updated_at: new Date().toISOString() })
        .eq('rfq_id', quote.rfqId)
        .neq('id', quote.id);

      // 3. Mark RFQ status as accepted
      await supabase
        .from('rfqs')
        .update({ status: 'accepted', updated_at: new Date().toISOString() })
        .eq('id', quote.rfqId);

      // Update local state
      setQuotesList((prev) =>
        prev.map((q) =>
          q.id === quote.id
            ? { ...q, status: 'accepted' }
            : { ...q, status: 'rejected' }
        )
      );

      if (selectedRfqDetail) {
        setSelectedRfqDetail({ ...selectedRfqDetail, status: 'accepted' });
      }

      setRfqs((prev) =>
        prev.map((r) => (r.id === quote.rfqId ? { ...r, status: 'accepted' } : r))
      );

      Alert.alert(
        'Quotation Accepted! 🎉',
        `You have accepted the quotation from ${quote.artisanName} for ₹${quote.totalPrice}. The artisan has been notified to start production.`
      );
    } catch (err: any) {
      console.error('Error accepting quote:', err);
      Alert.alert('Error', err?.message || 'Failed to accept quotation.');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Reject a quotation
  const handleRejectQuote = async (quote: RFQQuoteItem) => {
    speechService.triggerHaptic('warning');
    setActionLoadingId(quote.id);
    try {
      const { error } = await supabase
        .from('rfq_quotes')
        .update({ status: 'rejected', updated_at: new Date().toISOString() })
        .eq('id', quote.id);

      if (error) throw error;

      setQuotesList((prev) =>
        prev.map((q) => (q.id === quote.id ? { ...q, status: 'rejected' } : q))
      );
    } catch (err: any) {
      console.error('Error rejecting quote:', err);
    } finally {
      setActionLoadingId(null);
    }
  };

  // Message maker directly from quote
  const handleMessageMaker = (quote: RFQQuoteItem) => {
    speechService.triggerHaptic('light');
    setSelectedRfqDetail(null);
    router.push({
      pathname: '/(buyer)/messages' as any,
      params: {
        artisanId: quote.artisanId,
        artisanName: quote.artisanName,
        artisanCluster: quote.artisanCluster,
      },
    });
  };

  // Create new RFQ handler
  const handleCreateRfq = async (data: RfqDraftData) => {
    const buyerId = user?.id;
    if (!buyerId && !isGuest) {
      Alert.alert('Sign In Required', 'Please sign in to submit a Request for Quotation.');
      return;
    }

    setIsSubmittingRfq(true);
    try {
      let catId: string | null = null;
      const { data: catRow } = await supabase
        .from('categories')
        .select('id')
        .ilike('slug', `%${data.categoryId}%`)
        .maybeSingle();

      if (catRow?.id) {
        catId = catRow.id;
      } else {
        const { data: firstCat } = await supabase.from('categories').select('id').limit(1).single();
        catId = firstCat?.id || null;
      }

      if (!catId) {
        throw new Error('Valid craft category not found in catalog.');
      }

      const neededByDate = new Date();
      neededByDate.setDate(neededByDate.getDate() + (data.leadTimeDays || 14));
      const neededByStr = neededByDate.toISOString().split('T')[0];

      if (!isGuest && buyerId) {
        const { error: insertErr } = await supabase
          .from('rfqs')
          .insert({
            buyer_id: buyerId,
            category_id: catId,
            title: data.title,
            spec: {
              cluster: data.cluster || `${data.categoryName} Cluster`,
              delivery_location: data.deliveryLocation || 'India',
              specifications: data.specifications,
              category_name: data.categoryName,
              lead_time_days: data.leadTimeDays,
              is_cooperative: Boolean(data.isCooperative),
              reference_image_url: data.referenceImageUri || null,
              confidence_score: data.confidenceScore || null,
            },
            qty: data.quantity,
            target_price: data.targetPrice || null,
            needed_by: neededByStr,
            status: 'open',
          });

        if (insertErr) throw insertErr;
      }

      await fetchBuyerRFQs();
      setShowCreateModal(false);

      const successMsg =
        selectedLanguage === 'ta'
          ? 'மொத்த RFQ வெற்றிகரமாக வெளியிடப்பட்டது! கிளஸ்டர் கைவினைஞர்கள் விரைவில் மேற்கோள் அனுப்புவார்கள்.'
          : selectedLanguage === 'hi'
            ? 'थोक RFQ सफलतापूर्वक प्रकाशित हुआ! क्लस्टर कारीगर जल्द ही कोटेशन भेजेंगे।'
            : 'Bulk RFQ successfully published! Artisan clusters will submit quotations shortly.';

      speechService.speak(successMsg, selectedLanguage);
      Alert.alert(
        selectedLanguage === 'ta' ? 'வெற்றி 🎉' : selectedLanguage === 'hi' ? 'सफल 🎉' : 'Success 🎉',
        successMsg
      );
    } catch (err: any) {
      console.error('Error creating RFQ:', err);
      Alert.alert('Error', err?.message || 'Failed to submit RFQ.');
    } finally {
      setIsSubmittingRfq(false);
    }
  };

  const screenSpeech =
    selectedLanguage === 'ta'
      ? 'மொத்த விலைப்புள்ளி கோரிக்கைகள். கைவினைஞர்களிடமிருந்து பெறப்பட்ட மேற்கோள்களை இங்கே பார்வையிட்டு ஏற்றுக்கொள்ளலாம்.'
      : selectedLanguage === 'hi'
        ? 'थोक मांग एवं कोटेशन। यहाँ आप सीधे प्रमाणित कारीगर क्लस्टर से थोक मांग भेज सकते हैं और उनके कोटेशन स्वीकार कर सकते हैं।'
        : 'Wholesale Requests for Quotation (RFQs). Review direct quotes from GI-certified artisan clusters.';

  const handleSpeakRFQ = (item: RFQItem) => {
    speechService.triggerHaptic('light');
    const speech =
      selectedLanguage === 'ta'
        ? `${item.title}. அளவு: ${item.quantity}. பட்ஜெட்: ₹${item.targetBudget}. ${item.quotesReceived} மேற்கோள்கள் வந்துள்ளன.`
        : selectedLanguage === 'hi'
          ? `${item.title}. मात्रा: ${item.quantity} नग. कुल बजट: ₹${item.targetBudget}. कारीगरों से ${item.quotesReceived} कोटेशन प्राप्त हुए हैं.`
          : `${item.title}. Quantity: ${item.quantity} units. Target budget: ₹${item.targetBudget}. Received ${item.quotesReceived} artisan bids.`;
    speechService.speak(speech, selectedLanguage);
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <View style={styles.headerTitleCol}>
          <Text style={styles.headingTitle}>{t('postRfq', { ns: 'buyer' })}</Text>
          <Text style={styles.headingDesc}>{t('rfqSubtitle', { ns: 'buyer' })}</Text>
        </View>
        <SpeakScreenButton textToSpeak={screenSpeech} variant="header" />
      </View>

      <View style={styles.actionRow}>
        <Button
          title={
            selectedLanguage === 'ta'
              ? 'புதிய மொத்த RFQ உருவாக்கு ➕'
              : selectedLanguage === 'hi'
                ? 'नया थोक RFQ बनाएं ➕'
                : 'Create Bulk RFQ ➕'
          }
          variant="primary"
          size="medium"
          onPress={() => {
            speechService.triggerHaptic('medium');
            setShowCreateModal(true);
          }}
          accessibilityLabel="Create new bulk RFQ"
        />
      </View>

      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={COLORS.deepGreen} />
        </View>
      ) : rfqs.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyIcon}>📋</Text>
          <Text style={styles.emptyTitle}>
            {selectedLanguage === 'ta' ? 'RFQ எதுவும் உருவாக்கப்படவில்லை' : selectedLanguage === 'hi' ? 'कोई RFQ नहीं मिला' : 'No RFQs posted yet'}
          </Text>
          <Text style={styles.emptySub}>
            {selectedLanguage === 'ta'
              ? 'கைவினைஞர்களிடமிருந்து மொத்த விலைப்புள்ளிகளைப் பெற புதிய கோரிக்கையை உருவாக்கவும்.'
              : selectedLanguage === 'hi'
                ? 'कारीगरों से थोक कोटेशन प्राप्त करने के लिए अपना पहला मांग फॉर्म बनाएं।'
                : 'Create a bulk request for quotation to receive competitive bids directly from certified artisan clusters.'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={rfqs}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.rfqCard}
              onPress={() => handleOpenRfqQuotes(item)}
              activeOpacity={0.8}
            >
              <View style={styles.cardHeader}>
                <View style={{ flex: 1, marginRight: SPACING.xs }}>
                  <Text style={styles.rfqNum}>{item.rfqNumber}</Text>
                  <Text style={styles.title}>{item.title}</Text>
                  <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
                    {item.spec?.is_cooperative && (
                      <View style={{ backgroundColor: '#E8F5E9', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, alignSelf: 'flex-start' }}>
                        <Text style={{ fontSize: 10, fontWeight: '800', color: '#2E7D32' }}>🤝 Cooperative</Text>
                      </View>
                    )}
                    {item.spec?.reference_image_url && (
                      <View style={{ backgroundColor: '#FFF3E0', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, alignSelf: 'flex-start' }}>
                        <Text style={{ fontSize: 10, fontWeight: '800', color: '#E65100' }}>📸 Photo Spec</Text>
                      </View>
                    )}
                  </View>
                </View>
                <TouchableOpacity
                  style={styles.speakerBtn}
                  onPress={() => handleSpeakRFQ(item)}
                  accessibilityLabel="Speak RFQ details"
                >
                  <Text style={styles.speakerIcon}>🔊</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.clusterText}>
                📍 {item.cluster}
              </Text>

              <View style={styles.metaRow}>
                <View>
                  <Text style={styles.metaLabel}>
                    {selectedLanguage === 'ta' ? 'அளவு' : selectedLanguage === 'hi' ? 'मात्रा' : 'Volume'}
                  </Text>
                  <Text style={styles.metaVal}>
                    {item.quantity} {selectedLanguage === 'ta' ? 'அலகுகள்' : selectedLanguage === 'hi' ? 'नग' : 'units'}
                  </Text>
                </View>
                <View>
                  <Text style={styles.metaLabel}>
                    {selectedLanguage === 'ta' ? 'மதிப்பீட்டு பட்ஜெட்' : selectedLanguage === 'hi' ? 'अनुमानित बजट' : 'Target Budget'}
                  </Text>
                  <Text style={styles.metaVal}>
                    {formatCurrency(item.targetBudget, selectedLanguage)}
                  </Text>
                </View>
                <View>
                  <Text style={styles.metaLabel}>
                    {selectedLanguage === 'ta' ? 'மேற்கோள்கள்' : selectedLanguage === 'hi' ? 'प्राप्त कोटेशन' : 'Bids'}
                  </Text>
                  <Text style={[styles.metaVal, styles.quotesHighlight]}>
                    {item.quotesReceived} {selectedLanguage === 'ta' ? 'மேற்கோள்' : selectedLanguage === 'hi' ? 'कोटेशन' : 'Quotes'}
                  </Text>
                </View>
              </View>

              <View style={styles.cardFooter}>
                <View
                  style={[
                    styles.statusBadge,
                    item.status === 'accepted'
                      ? styles.badgeAccepted
                      : item.status === 'quoted'
                        ? styles.badgeQuoted
                        : styles.badgeOpen,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      item.status === 'accepted'
                        ? styles.statusAcceptedText
                        : item.status === 'quoted'
                          ? styles.statusQuotedText
                          : styles.statusOpenText,
                    ]}
                  >
                    {item.status === 'accepted'
                      ? (selectedLanguage === 'ta' ? '✓ ஏற்கப்பட்டது' : selectedLanguage === 'hi' ? '✓ स्वीकृत' : '✓ Accepted')
                      : item.status === 'quoted'
                        ? (selectedLanguage === 'ta' ? '✓ மேற்கோள் பெறப்பட்டது' : selectedLanguage === 'hi' ? '✓ कोटेशन प्राप्त' : '✓ Quotes Received')
                        : (selectedLanguage === 'ta' ? '⏳ கிளஸ்டருக்கு அனுப்பப்பட்டது' : selectedLanguage === 'hi' ? '⏳ क्लस्टर को भेजा गया' : '⏳ Dispatched to Cluster')}
                  </Text>
                </View>

                <View style={styles.viewQuotesBtn}>
                  <Text style={styles.viewQuotesText}>
                    {selectedLanguage === 'ta' ? 'மேற்கோள்களைக் காண்க →' : selectedLanguage === 'hi' ? 'कोटेशन देखें →' : 'View Quotes →'}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          )}
        />
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL 1: RFQ Details & Received Quotations                    */}
      {/* ------------------------------------------------------------- */}
      <Modal
        visible={Boolean(selectedRfqDetail)}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSelectedRfqDetail(null)}
      >
        {selectedRfqDetail && (
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={styles.rfqNum}>{selectedRfqDetail.rfqNumber}</Text>
                <Text style={styles.modalHeaderTitle} numberOfLines={1}>
                  {selectedRfqDetail.title}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setSelectedRfqDetail(null)}
                accessibilityLabel="Close RFQ details"
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.detailScrollContent}>
              {/* RFQ Specifications Summary */}
              <View style={styles.rfqDetailBox}>
                <Text style={styles.rfqDetailSectionTitle}>📋 RFQ Specifications</Text>
                <View style={styles.detailGrid}>
                  <View style={styles.detailItem}>
                    <Text style={styles.detailItemLabel}>Target Cluster:</Text>
                    <Text style={styles.detailItemValue}>{selectedRfqDetail.cluster}</Text>
                  </View>
                  <View style={styles.detailItem}>
                    <Text style={styles.detailItemLabel}>Requested Quantity:</Text>
                    <Text style={styles.detailItemValue}>{selectedRfqDetail.quantity} units</Text>
                  </View>
                  <View style={styles.detailItem}>
                    <Text style={styles.detailItemLabel}>Target Unit Price:</Text>
                    <Text style={styles.detailItemValue}>
                      {formatCurrency(selectedRfqDetail.targetBudget, selectedLanguage)}
                    </Text>
                  </View>
                  {selectedRfqDetail.neededBy && (
                    <View style={styles.detailItem}>
                      <Text style={styles.detailItemLabel}>Required Delivery Date:</Text>
                      <Text style={styles.detailItemValue}>{selectedRfqDetail.neededBy}</Text>
                    </View>
                  )}
                  {selectedRfqDetail.spec?.delivery_location && (
                    <View style={styles.detailItem}>
                      <Text style={styles.detailItemLabel}>Delivery Destination:</Text>
                      <Text style={styles.detailItemValue}>{selectedRfqDetail.spec.delivery_location}</Text>
                    </View>
                  )}
                </View>

                {selectedRfqDetail.spec?.specifications ? (
                  <View style={styles.specNotesBox}>
                    <Text style={styles.specNotesLabel}>Custom Requirements & Material Notes:</Text>
                    <Text style={styles.specNotesText}>{selectedRfqDetail.spec.specifications}</Text>
                  </View>
                ) : null}
              </View>

              {/* Quotations List Header */}
              <View style={styles.quotesSectionHeader}>
                <Text style={styles.quotesSectionTitle}>
                  Received Quotations ({quotesList.length})
                </Text>
                <Text style={styles.quotesSectionSub}>
                  Compare bids from verified cluster artisans. Select one to accept.
                </Text>
              </View>

              {loadingQuotes ? (
                <View style={styles.loadingBox}>
                  <ActivityIndicator size="large" color={COLORS.deepGreen} />
                </View>
              ) : quotesList.length === 0 ? (
                <View style={styles.emptyQuotesCard}>
                  <Text style={{ fontSize: 32, marginBottom: 8 }}>⏳</Text>
                  <Text style={styles.emptyQuotesTitle}>No quotations received yet</Text>
                  <Text style={styles.emptyQuotesSub}>
                    Artisans in {selectedRfqDetail.cluster} have been notified. When they submit bids, they will appear here.
                  </Text>
                </View>
              ) : (
                quotesList.map((quote) => {
                  const isAccepted = quote.status === 'accepted';
                  const isRejected = quote.status === 'rejected';
                  const isPendingAction = actionLoadingId === quote.id;

                  return (
                    <View
                      key={quote.id}
                      style={[
                        styles.quoteCard,
                        isAccepted && styles.quoteCardAccepted,
                        isRejected && styles.quoteCardRejected,
                      ]}
                    >
                      <View style={styles.quoteCardTop}>
                        <UserAvatar
                          avatarUrl={quote.artisanAvatarUrl}
                          name={quote.artisanName}
                          role="artisan"
                          size={40}
                        />
                        <View style={{ flex: 1, marginLeft: SPACING.sm }}>
                          <Text style={styles.quoteArtisanName}>{quote.artisanName}</Text>
                          <Text style={styles.quoteArtisanCluster}>📍 {quote.artisanCluster}</Text>
                        </View>
                        <View
                          style={[
                            styles.quoteStatusBadge,
                            isAccepted
                              ? styles.badgeAccepted
                              : isRejected
                                ? styles.badgeRejected
                                : styles.badgeQuoted,
                          ]}
                        >
                          <Text
                            style={[
                              styles.quoteStatusText,
                              isAccepted
                                ? styles.statusAcceptedText
                                : isRejected
                                  ? styles.statusRejectedText
                                  : styles.statusQuotedText,
                            ]}
                          >
                            {isAccepted ? '✓ Accepted' : isRejected ? '✕ Rejected' : 'Quote Submitted'}
                          </Text>
                        </View>
                      </View>

                      {/* Pricing Breakdown */}
                      <View style={styles.quotePriceRow}>
                        <View>
                          <Text style={styles.quotePriceLabel}>Quoted Unit Price</Text>
                          <Text style={styles.quoteUnitPrice}>
                            {formatCurrency(quote.unitPrice, selectedLanguage)}
                          </Text>
                        </View>
                        <View>
                          <Text style={styles.quotePriceLabel}>Total Quote ({quote.qty} units)</Text>
                          <Text style={styles.quoteTotalPrice}>
                            {formatCurrency(quote.totalPrice, selectedLanguage)}
                          </Text>
                        </View>
                        <View>
                          <Text style={styles.quotePriceLabel}>Lead Time</Text>
                          <Text style={styles.quoteLeadTime}>{quote.leadTimeDays} days</Text>
                        </View>
                      </View>

                      {quote.note ? (
                        <View style={styles.quoteNoteBox}>
                          <Text style={styles.quoteNoteText}>"{quote.note}"</Text>
                        </View>
                      ) : null}

                      {/* Action Buttons */}
                      <View style={styles.quoteActionRow}>
                        <TouchableOpacity
                          style={styles.quoteMsgBtn}
                          onPress={() => handleMessageMaker(quote)}
                        >
                          <Text style={styles.quoteMsgBtnText}>💬 Message Maker</Text>
                        </TouchableOpacity>

                        {selectedRfqDetail.status !== 'accepted' && quote.status === 'submitted' && (
                          <>
                            <TouchableOpacity
                              style={styles.quoteRejectBtn}
                              onPress={() => handleRejectQuote(quote)}
                              disabled={isPendingAction}
                            >
                              <Text style={styles.quoteRejectBtnText}>✕ Decline</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                              style={styles.quoteAcceptBtn}
                              onPress={() => handleAcceptQuote(quote)}
                              disabled={isPendingAction}
                            >
                              {isPendingAction ? (
                                <ActivityIndicator size="small" color="#FFF" />
                              ) : (
                                <Text style={styles.quoteAcceptBtnText}>✓ Accept Quotation</Text>
                              )}
                            </TouchableOpacity>
                          </>
                        )}
                      </View>
                    </View>
                  );
                })
              )}
            </ScrollView>
          </View>
        )}
      </Modal>

      {/* ------------------------------------------------------------- */}
      {/* MODAL 2: Create Bulk RFQ                                      */}
      {/* ------------------------------------------------------------- */}
      <Modal
        visible={showCreateModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowCreateModal(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalHeaderTitle}>
              {selectedLanguage === 'ta'
                ? '📋 புதிய மொத்த RFQ உருவாக்கு'
                : selectedLanguage === 'hi'
                  ? '📋 नया थोक RFQ मांग बनाएं'
                  : '📋 Create Bulk Request for Quote'}
            </Text>
            <TouchableOpacity
              style={styles.modalCloseBtn}
              onPress={() => setShowCreateModal(false)}
              accessibilityLabel="Close RFQ form"
            >
              <Text style={styles.modalCloseText}>✕</Text>
            </TouchableOpacity>
          </View>
          <RfqBuilder
            initialData={initialRfqData}
            isSubmitting={isSubmittingRfq}
            onSubmit={handleCreateRfq}
            onCancel={() => setShowCreateModal(false)}
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTitleCol: {
    flex: 1,
  },
  headingTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  headingDesc: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  actionRow: {
    padding: SPACING.md,
    backgroundColor: COLORS.surfaceRaised,
  },
  loadingBox: {
    paddingVertical: 50,
    alignItems: 'center',
  },
  emptyBox: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    margin: SPACING.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyIcon: {
    fontSize: 40,
    marginBottom: SPACING.sm,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: 4,
  },
  emptySub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  listContent: {
    padding: SPACING.md,
    gap: SPACING.md,
  },
  rfqCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  rfqNum: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  speakerBtn: {
    padding: 4,
  },
  speakerIcon: {
    fontSize: 18,
  },
  clusterText: {
    fontSize: 13,
    color: COLORS.terracottaDark,
    fontWeight: '600',
    marginTop: 4,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: COLORS.creamSurface,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    marginVertical: SPACING.sm,
  },
  metaLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  metaVal: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  quotesHighlight: {
    color: COLORS.deepGreen,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: SPACING.xs,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
  },
  badgeAccepted: {
    backgroundColor: COLORS.actionGreenLight,
  },
  badgeQuoted: {
    backgroundColor: COLORS.greenSurface,
  },
  badgeOpen: {
    backgroundColor: COLORS.creamMuted,
  },
  badgeRejected: {
    backgroundColor: COLORS.actionRedLight,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  statusAcceptedText: {
    color: COLORS.deepGreen,
    fontWeight: '800',
  },
  statusQuotedText: {
    color: COLORS.deepGreen,
  },
  statusOpenText: {
    color: COLORS.textSecondary,
  },
  statusRejectedText: {
    color: COLORS.actionRed,
  },
  viewQuotesBtn: {
    paddingVertical: 4,
    paddingHorizontal: SPACING.sm,
  },
  viewQuotesText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.terracotta,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  modalHeaderTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.creamMuted,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCloseText: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  detailScrollContent: {
    padding: SPACING.md,
    paddingBottom: SPACING.xxl,
  },
  rfqDetailBox: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  rfqDetailSectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: SPACING.sm,
  },
  detailGrid: {
    gap: 6,
  },
  detailItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  detailItemLabel: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  detailItemValue: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  specNotesBox: {
    marginTop: SPACING.sm,
    padding: SPACING.sm,
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.sm,
  },
  specNotesLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.terracottaDark,
    marginBottom: 2,
  },
  specNotesText: {
    fontSize: 12,
    color: COLORS.textPrimary,
    lineHeight: 16,
  },
  quotesSectionHeader: {
    marginBottom: SPACING.sm,
  },
  quotesSectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  quotesSectionSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  emptyQuotesCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyQuotesTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  emptyQuotesSub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
  quoteCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.sm,
  },
  quoteCardAccepted: {
    borderColor: COLORS.actionGreen,
    backgroundColor: '#F4FBF4',
  },
  quoteCardRejected: {
    opacity: 0.6,
  },
  quoteCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: SPACING.xs,
  },
  quoteArtisanName: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  quoteArtisanCluster: {
    fontSize: 12,
    color: COLORS.deepGreen,
    fontWeight: '600',
    marginTop: 1,
  },
  quoteStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
  },
  quoteStatusText: {
    fontSize: 11,
    fontWeight: '800',
  },
  quotePriceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: COLORS.creamSurface,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    marginVertical: SPACING.xs,
  },
  quotePriceLabel: {
    fontSize: 10,
    color: COLORS.textMuted,
  },
  quoteUnitPrice: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.terracotta,
  },
  quoteTotalPrice: {
    fontSize: 14,
    fontWeight: '900',
    color: COLORS.deepGreen,
  },
  quoteLeadTime: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  quoteNoteBox: {
    marginVertical: SPACING.xs,
  },
  quoteNoteText: {
    fontSize: 12,
    fontStyle: 'italic',
    color: COLORS.textSecondary,
  },
  quoteActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: SPACING.xs,
    marginTop: SPACING.xs,
  },
  quoteMsgBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.creamMuted,
  },
  quoteMsgBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.deepGreen,
  },
  quoteRejectBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.actionRedLight,
  },
  quoteRejectBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.actionRed,
  },
  quoteAcceptBtn: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.deepGreen,
    minWidth: 120,
    alignItems: 'center',
  },
  quoteAcceptBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFF',
  },
});
