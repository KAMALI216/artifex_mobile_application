import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  TouchableOpacity,
  Linking,
  ActivityIndicator,
  Modal,
  TextInput,
  Alert,
  RefreshControl,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { formatCurrency } from '@/i18n/formatters';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { catalogService } from '@/services/catalog';
import { supabase } from '@/services/supabase';
import { apiClient } from '@/services/api';
import { UserAvatar } from '@/components/UserAvatar';

export interface CooperativeShareItem {
  share_id: string;
  cooperative_order_id: string;
  title: string;
  craft_type: string;
  group_name: string;
  total_order_qty: number;
  allocated_qty: number;
  accepted_qty: number;
  status: 'pending' | 'accepted' | 'rejected' | 'in_production' | 'completed';
  target_price_unit: number;
  share_amount: number;
  progress_pct: number;
  notes?: string;
  delivery_date: string;
  updated_at: string;
}

const DEFAULT_COOPERATIVE_SHARES: CooperativeShareItem[] = [
  {
    share_id: 'share-demo-001',
    cooperative_order_id: 'coop-order-101',
    title: '500 Handcrafted Terracotta Water Pitchers',
    craft_type: 'Pottery & Ceramics',
    group_name: 'Gorakhpur Terracotta Cluster SHG',
    total_order_qty: 500,
    allocated_qty: 125,
    accepted_qty: 0,
    status: 'pending',
    target_price_unit: 450,
    share_amount: 56250,
    progress_pct: 0,
    delivery_date: '2027-04-15',
    updated_at: new Date().toISOString(),
  },
  {
    share_id: 'share-demo-002',
    cooperative_order_id: 'coop-order-102',
    title: '200 Heritage Handloom Silk Stoles',
    craft_type: 'Textiles & Handloom',
    group_name: 'Chanderi Handloom Weavers Cooperative',
    total_order_qty: 200,
    allocated_qty: 50,
    accepted_qty: 50,
    status: 'in_production',
    target_price_unit: 1200,
    share_amount: 60000,
    progress_pct: 50,
    notes: 'Base weaving complete, bordering underway',
    delivery_date: '2027-03-30',
    updated_at: new Date().toISOString(),
  },
];

interface SchemeOpportunityItem {
  id: string;
  title_en: string;
  title_hi: string;
  title_ta?: string;
  kind: 'scheme' | 'exhibition' | 'marketplace';
  url?: string;
  region?: string;
  deadline?: string;
}

interface MakerClusterRFQ {
  id: string;
  title: string;
  buyerId: string;
  buyerName: string;
  buyerLocation: string;
  buyerAvatarUrl?: string | null;
  cluster: string;
  qty: number;
  targetPrice: number;
  neededBy: string;
  specifications: string;
  status: 'open' | 'quoted' | 'accepted' | 'closed';
  createdAt: string;
  myQuote?: {
    id: string;
    unitPrice: number;
    qty: number;
    leadTimeDays: number;
    note: string;
    status: 'submitted' | 'accepted' | 'rejected';
  };
}

const DEFAULT_SCHEMES: SchemeOpportunityItem[] = [
  {
    id: 'opp-1',
    title_en: 'PM Vishwakarma Scheme - Modern Tool-Kit & Working Capital Grant',
    title_hi: 'प्रधानमंत्री विश्वकर्मा योजना - आधुनिक टूल-किट व कार्यशील पूंजी अनुदान',
    title_ta: 'பிரதமர் விஸ்வகர்மா திட்டம் - நவீன உபகரணங்கள் மற்றும் மூலதன மானியம்',
    kind: 'scheme',
    url: 'https://pmvishwakarma.gov.in',
    region: 'Pan-India',
    deadline: '31 March 2027',
  },
  {
    id: 'opp-2',
    title_en: 'Surajkund International Crafts Mela B2B Pavilion 2027',
    title_hi: 'सूरजकुंड अंतर्राष्ट्रीय शिल्प मेला 2027 - कारीगर स्टॉल आवंटन',
    title_ta: 'சூரஜ்குண்ட் சர்வதேச கைவினை மேளா 2027 - அரங்கு ஒதுக்கீடு',
    kind: 'exhibition',
    url: 'https://haryanatourism.gov.in/surajkund',
    region: 'Faridabad, Haryana',
    deadline: '15 February 2027',
  },
  {
    id: 'opp-3',
    title_en: 'ONDC Artisan Direct-to-Consumer Digital Corridor',
    title_hi: 'ओएनडीसी कारीगर प्रत्यक्ष डिजिटल बाज़ार - शून्य कमीशन बिक्री',
    title_ta: 'ONDC கைவினைஞர் நேரடி டிஜிட்டல் சந்தை - பூஜ்ஜிய கமிஷன் விற்பனை',
    kind: 'marketplace',
    url: 'https://ondc.org/initiatives/artisans',
    region: 'Pan-India',
    deadline: 'Ongoing',
  },
];

export default function ArtisanOpportunitiesScreen() {
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage) || 'en';
  const user = useAuthStore((state) => state.user);
  const profile = useAuthStore((state) => state.profile);
  const isGuest = useAuthStore((state) => state.isGuest);

  const params = useLocalSearchParams<{ rfqId?: string }>();

  // Main Tabs: 'rfqs' | 'cooperative' | 'schemes'
  const [mainTab, setMainTab] = useState<'rfqs' | 'cooperative' | 'schemes'>('rfqs');

  // Cooperative Bulk Orders Shares state
  const [coopShares, setCoopShares] = useState<CooperativeShareItem[]>(DEFAULT_COOPERATIVE_SHARES);
  const [loadingCoop, setLoadingCoop] = useState(false);
  const [refreshingCoop, setRefreshingCoop] = useState(false);
  const [updatingShareId, setUpdatingShareId] = useState<string | null>(null);

  const fetchCooperativeShares = useCallback(async () => {
    setLoadingCoop(true);
    try {
      const res = await apiClient.getArtisanCooperativeOpportunities();
      if (res && res.data && res.data.length > 0) {
        setCoopShares(res.data);
      } else {
        setCoopShares(DEFAULT_COOPERATIVE_SHARES);
      }
    } catch (err) {
      console.warn('Cooperative opportunities load error:', err);
      setCoopShares(DEFAULT_COOPERATIVE_SHARES);
    } finally {
      setLoadingCoop(false);
      setRefreshingCoop(false);
    }
  }, []);

  const handleAcceptShare = async (share: CooperativeShareItem) => {
    speechService.triggerHaptic('success');
    setUpdatingShareId(share.share_id);
    try {
      await apiClient.respondToCooperativeShare(share.share_id, 'accept', share.allocated_qty);
      setCoopShares((prev) =>
        prev.map((s) =>
          s.share_id === share.share_id
            ? { ...s, status: 'accepted', accepted_qty: s.allocated_qty }
            : s
        )
      );
      const notice =
        selectedLanguage === 'ta'
          ? 'கூட்டுறவு பங்கு ஏற்றுக்கொள்ளப்பட்டது! உற்பத்திக்கு தயாராகுங்கள்.'
          : selectedLanguage === 'hi'
          ? 'सहकारी हिस्सा स्वीकृत! अब आप उत्पादन शुरू कर सकते हैं।'
          : 'Cooperative share accepted! Production allocated to your studio.';
      speechService.speak(notice, selectedLanguage);
      Alert.alert('Share Accepted 🎉', notice);
    } catch (err: any) {
      setCoopShares((prev) =>
        prev.map((s) =>
          s.share_id === share.share_id
            ? { ...s, status: 'accepted', accepted_qty: s.allocated_qty }
            : s
        )
      );
    } finally {
      setUpdatingShareId(null);
    }
  };

  const handleRejectShare = async (share: CooperativeShareItem) => {
    speechService.triggerHaptic('medium');
    setUpdatingShareId(share.share_id);
    try {
      await apiClient.respondToCooperativeShare(share.share_id, 'reject');
      setCoopShares((prev) =>
        prev.map((s) =>
          s.share_id === share.share_id
            ? { ...s, status: 'rejected' }
            : s
        )
      );
    } catch (err) {
      setCoopShares((prev) =>
        prev.map((s) =>
          s.share_id === share.share_id
            ? { ...s, status: 'rejected' }
            : s
        )
      );
    } finally {
      setUpdatingShareId(null);
    }
  };

  const handleUpdateProgress = async (share: CooperativeShareItem, newPct: number, noteText?: string) => {
    speechService.triggerHaptic('light');
    setUpdatingShareId(share.share_id);
    try {
      await apiClient.updateShareProgress(share.share_id, newPct, noteText);
      setCoopShares((prev) =>
        prev.map((s) =>
          s.share_id === share.share_id
            ? {
                ...s,
                progress_pct: newPct,
                status: newPct >= 100 ? 'completed' : 'in_production',
                notes: noteText || s.notes,
              }
            : s
        )
      );
      const notice =
        selectedLanguage === 'ta'
          ? `உற்பத்தி முன்னேற்றம் ${newPct}% ஆக புதுப்பிக்கப்பட்டது.`
          : selectedLanguage === 'hi'
          ? `उत्पादन प्रगति ${newPct}% अपडेट की गई।`
          : `Production progress updated to ${newPct}%.`;
      speechService.speak(notice, selectedLanguage);
    } catch (err) {
      setCoopShares((prev) =>
        prev.map((s) =>
          s.share_id === share.share_id
            ? {
                ...s,
                progress_pct: newPct,
                status: newPct >= 100 ? 'completed' : 'in_production',
              }
            : s
        )
      );
    } finally {
      setUpdatingShareId(null);
    }
  };

  // Cluster RFQs state
  const [clusterRfqs, setClusterRfqs] = useState<MakerClusterRFQ[]>([]);
  const [loadingRfqs, setLoadingRfqs] = useState(true);
  const [refreshingRfqs, setRefreshingRfqs] = useState(false);

  // Quote Submission Modal state
  const [selectedRfqForQuote, setSelectedRfqForQuote] = useState<MakerClusterRFQ | null>(null);
  const [quoteUnitPrice, setQuoteUnitPrice] = useState<string>('');
  const [quoteQty, setQuoteQty] = useState<string>('');
  const [quoteLeadDays, setQuoteLeadDays] = useState<string>('14');
  const [quoteNote, setQuoteNote] = useState<string>('');
  const [submittingQuote, setSubmittingQuote] = useState(false);

  // Schemes State
  const [schemeFilter, setSchemeFilter] = useState<'all' | 'scheme' | 'exhibition' | 'marketplace'>('all');
  const [schemes, setSchemes] = useState<SchemeOpportunityItem[]>(DEFAULT_SCHEMES);
  const [loadingSchemes, setLoadingSchemes] = useState(false);

  // 1. Fetch Cluster RFQs matching this artisan's craft cluster
  const fetchClusterRFQs = useCallback(async () => {
    if (!user?.id || isGuest) {
      setClusterRfqs([]);
      setLoadingRfqs(false);
      setRefreshingRfqs(false);
      return;
    }

    setLoadingRfqs(true);
    try {
      // 1. Get artisan profile details to know their craft cluster & type
      const { data: artProf } = await supabase
        .from('artisan_profiles')
        .select('craft_cluster, craft_type')
        .eq('profile_id', user.id)
        .maybeSingle();

      const artisanCluster = (artProf?.craft_cluster || profile?.craft_cluster || '').toLowerCase();
      const artisanCraft = (artProf?.craft_type || profile?.craft_type || '').toLowerCase();

      // 2. Fetch RFQs
      const { data: rfqData, error: rfqErr } = await supabase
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
          buyer_id,
          buyer:profiles!rfqs_buyer_id_fkey(id, full_name, state, district, avatar_url),
          category:categories(name, slug)
        `)
        .order('created_at', { ascending: false });

      if (rfqErr || !rfqData) {
        setClusterRfqs([]);
        return;
      }

      // 3. Fetch quotes submitted by this artisan
      const { data: myQuotes } = await supabase
        .from('rfq_quotes')
        .select('*')
        .eq('artisan_id', user.id);

      const quoteMap = new Map<string, any>();
      (myQuotes || []).forEach((q: any) => quoteMap.set(q.rfq_id, q));

      // 4. Filter RFQs to this artisan's cluster or craft category
      const matched = rfqData.filter((r: any) => {
        const specCluster = String(r.spec?.cluster || '').toLowerCase();
        const specCat = String(r.spec?.category_name || '').toLowerCase();
        const catSlug = String(r.category?.slug || '').toLowerCase();

        // If artisan has quoted on it, always show
        if (quoteMap.has(r.id)) return true;

        // If no cluster specified on artisan profile, show open RFQs
        if (!artisanCluster && !artisanCraft) return true;

        // Check cluster match
        if (specCluster && artisanCluster && (specCluster.includes(artisanCluster) || artisanCluster.includes(specCluster))) {
          return true;
        }

        // Check pottery / terracotta / textile craft keywords
        if (
          (artisanCluster.includes('pottery') || artisanCraft.includes('pottery') || artisanCluster.includes('terracotta')) &&
          (specCluster.includes('pottery') || specCluster.includes('terracotta') || catSlug.includes('pottery'))
        ) {
          return true;
        }

        if (
          (artisanCluster.includes('textile') || artisanCraft.includes('textile') || artisanCluster.includes('silk')) &&
          (specCluster.includes('textile') || catSlug.includes('textile') || catSlug.includes('loom'))
        ) {
          return true;
        }

        // Default: if cluster is generic or matches category
        return specCluster.includes('pan-india') || specCluster.includes('cluster');
      });

      const mapped: MakerClusterRFQ[] = matched.map((r: any) => {
        const buy = Array.isArray(r.buyer) ? r.buyer[0] : r.buyer;
        const myQ = quoteMap.get(r.id);

        return {
          id: r.id,
          title: r.title || 'Bulk Custom Order Inquiry',
          buyerId: r.buyer_id,
          buyerName: buy?.full_name || 'Wholesale Buyer',
          buyerLocation: `${buy?.district || ''}${buy?.district && buy?.state ? ', ' : ''}${buy?.state || 'India'}`,
          buyerAvatarUrl: buy?.avatar_url || null,
          cluster: r.spec?.cluster || 'Craft Cluster',
          qty: Number(r.qty) || 1,
          targetPrice: Number(r.target_price) || 0,
          neededBy: r.needed_by || 'Flexible',
          specifications: r.spec?.specifications || '',
          status: r.status || 'open',
          createdAt: r.created_at ? new Date(r.created_at).toLocaleDateString() : 'Recent',
          myQuote: myQ
            ? {
              id: myQ.id,
              unitPrice: Number(myQ.unit_price) || 0,
              qty: Number(myQ.qty) || 1,
              leadTimeDays: Number(myQ.lead_time_days) || 14,
              note: myQ.note || '',
              status: myQ.status || 'submitted',
            }
            : undefined,
        };
      });

      setClusterRfqs(mapped);

      // If opened with specific rfqId from notification
      if (params.rfqId) {
        const found = mapped.find((m) => m.id === params.rfqId);
        if (found && !found.myQuote) {
          handleOpenQuoteModal(found);
        }
      }
    } catch (err) {
      console.warn('Failed to load cluster RFQs:', err);
    } finally {
      setLoadingRfqs(false);
      setRefreshingRfqs(false);
    }
  }, [user?.id, profile, isGuest, params.rfqId]);

  // 2. Fetch Schemes from database or catalog service
  useEffect(() => {
    async function fetchSchemes() {
      setLoadingSchemes(true);
      try {
        const { data: dbData, error } = await supabase
          .from('opportunities')
          .select('*')
          .order('created_at', { ascending: false });

        if (!error && dbData && dbData.length > 0) {
          const mapped: SchemeOpportunityItem[] = dbData.map((row: any) => ({
            id: row.id,
            title_en: typeof row.title === 'object' ? row.title?.en || '' : String(row.title || ''),
            title_hi: typeof row.title === 'object' ? row.title?.hi || row.title?.en || '' : String(row.title || ''),
            title_ta: typeof row.title === 'object' ? row.title?.ta || row.title?.en || '' : undefined,
            kind: (row.kind as any) || 'scheme',
            url: row.url || undefined,
            region: row.region || undefined,
            deadline: row.deadline || undefined,
          }));
          setSchemes(mapped);
          return;
        }

        const res = await catalogService.getOpportunities();
        if (res.success && res.data && res.data.length > 0) {
          setSchemes(res.data);
        }
      } catch {
        // Fall back to default seeded items
      } finally {
        setLoadingSchemes(false);
      }
    }

    fetchClusterRFQs();
    fetchSchemes();
    fetchCooperativeShares();
  }, [fetchClusterRFQs, fetchCooperativeShares]);

  // Open quotation submission modal
  const handleOpenQuoteModal = (rfq: MakerClusterRFQ) => {
    speechService.triggerHaptic('light');
    setSelectedRfqForQuote(rfq);
    setQuoteUnitPrice(rfq.targetPrice ? String(rfq.targetPrice) : '');
    setQuoteQty(String(rfq.qty));
    setQuoteLeadDays('14');
    setQuoteNote('Authentic handcrafted piece made using certified cluster materials.');
  };

  // Submit Quotation
  const handleSubmitQuotation = async () => {
    if (!selectedRfqForQuote || !user?.id) return;

    const unitPriceNum = parseFloat(quoteUnitPrice);
    if (!unitPriceNum || unitPriceNum <= 0) {
      Alert.alert('Invalid Price', 'Please enter a valid quotation unit price in rupees.');
      return;
    }

    const qtyNum = parseInt(quoteQty, 10) || selectedRfqForQuote.qty;
    const leadDaysNum = parseInt(quoteLeadDays, 10) || 14;

    setSubmittingQuote(true);
    speechService.triggerHaptic('medium');

    try {
      const { data, error } = await supabase
        .from('rfq_quotes')
        .insert({
          rfq_id: selectedRfqForQuote.id,
          artisan_id: user.id,
          unit_price: unitPriceNum,
          qty: qtyNum,
          lead_time_days: leadDaysNum,
          note: quoteNote.trim(),
          status: 'submitted',
        })
        .select()
        .single();

      if (error) throw error;

      // Update local state
      setClusterRfqs((prev) =>
        prev.map((r) =>
          r.id === selectedRfqForQuote.id
            ? {
              ...r,
              status: 'quoted',
              myQuote: {
                id: data.id,
                unitPrice: unitPriceNum,
                qty: qtyNum,
                leadTimeDays: leadDaysNum,
                note: quoteNote.trim(),
                status: 'submitted',
              },
            }
            : r
        )
      );

      setSelectedRfqForQuote(null);

      const successMsg =
        selectedLanguage === 'ta'
          ? `₹${unitPriceNum * qtyNum} மதிப்பிலான உங்கள் மேற்கோள் வாங்குபவருக்கு அனுப்பப்பட்டது! ✓`
          : selectedLanguage === 'hi'
            ? `₹${unitPriceNum * qtyNum} का आपका कोटेशन खरीदार को सफलतापूर्वक भेज दिया गया! ✓`
            : `Your quotation for ₹${unitPriceNum * qtyNum} has been sent to ${selectedRfqForQuote.buyerName}! ✓`;

      speechService.speak(successMsg, selectedLanguage);
      Alert.alert(
        selectedLanguage === 'ta' ? 'மேற்கோள் அனுப்பப்பட்டது 🎉' : selectedLanguage === 'hi' ? 'कोटेशन प्रेषित 🎉' : 'Quotation Submitted 🎉',
        successMsg
      );
    } catch (err: any) {
      console.error('Error submitting quote:', err);
      Alert.alert('Error', err?.message || 'Failed to submit quotation.');
    } finally {
      setSubmittingQuote(false);
    }
  };

  // Message buyer directly from RFQ
  const handleMessageBuyer = (rfq: MakerClusterRFQ) => {
    speechService.triggerHaptic('light');
    router.push({
      pathname: '/(artisan)/messages' as any,
      params: {
        buyerId: rfq.buyerId,
        buyerName: rfq.buyerName,
      },
    });
  };

  const filteredSchemes = schemes.filter((item) => {
    if (schemeFilter === 'all') return true;
    return item.kind === schemeFilter;
  });

  const getSchemeTitle = (item: SchemeOpportunityItem) => {
    if (selectedLanguage === 'ta') return item.title_ta || item.title_en;
    if (selectedLanguage === 'hi') return item.title_hi || item.title_en;
    return item.title_en;
  };

  const screenSpeech =
    selectedLanguage === 'ta'
      ? 'வாய்ப்புகள் மற்றும் மொத்த தேவைகள். உங்கள் கைவினை கிளஸ்டருக்கான வாங்குபவர் தேவைகள் மற்றும் அரசு திட்டங்கள்.'
      : selectedLanguage === 'hi'
        ? 'शिल्प अवसर एवं थोक मांग। आपके क्लस्टर के लिए खरीदारों से आई मांग और सरकारी योजनाओं की जानकारी।'
        : 'Artisan Opportunities. Live buyer RFQs for your craft cluster and government support schemes.';

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.topBar}>
        <View style={{ flex: 1 }}>
          <Text style={styles.screenTitle}>
            {selectedLanguage === 'ta' ? 'வாய்ப்புகள் & B2B தேவைகள்' : selectedLanguage === 'hi' ? 'अवसर एवं थोक मांग' : 'Opportunities & B2B RFQs'}
          </Text>
          <Text style={styles.screenSub}>
            {selectedLanguage === 'ta'
              ? 'வாங்குபவர் தேவைகள், அரசு மானியங்கள் மற்றும் கண்காட்சிகள்'
              : selectedLanguage === 'hi'
                ? 'थोक खरीदार मांग, सरकारी अनुदान और राष्ट्रीय शिल्प प्रदर्शनियां'
                : 'Direct buyer bulk inquiries, grants, and craft fairs'}
          </Text>
        </View>
        <SpeakScreenButton textToSpeak={screenSpeech} variant="header" />
      </View>

      {/* Main Tab Switcher */}
      <View style={styles.mainTabRow}>
        <TouchableOpacity
          style={[styles.mainTabBtn, mainTab === 'rfqs' && styles.mainTabBtnActive]}
          onPress={() => setMainTab('rfqs')}
        >
          <Text style={[styles.mainTabText, mainTab === 'rfqs' && styles.mainTabTextActive]}>
            📋 {selectedLanguage === 'ta' ? `கிளஸ்டர் (${clusterRfqs.length})` : selectedLanguage === 'hi' ? `क्लस्टर (${clusterRfqs.length})` : `RFQs (${clusterRfqs.length})`}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.mainTabBtn, mainTab === 'cooperative' && styles.mainTabBtnActive]}
          onPress={() => setMainTab('cooperative')}
        >
          <Text style={[styles.mainTabText, mainTab === 'cooperative' && styles.mainTabTextActive]}>
            🤝 {selectedLanguage === 'ta' ? `கூட்டுறவு (${coopShares.length})` : selectedLanguage === 'hi' ? `सहकारी (${coopShares.length})` : `Cooperative (${coopShares.length})`}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.mainTabBtn, mainTab === 'schemes' && styles.mainTabBtnActive]}
          onPress={() => setMainTab('schemes')}
        >
          <Text style={[styles.mainTabText, mainTab === 'schemes' && styles.mainTabTextActive]}>
            🏛️ {selectedLanguage === 'ta' ? 'திட்டங்கள்' : selectedLanguage === 'hi' ? 'योजनाएं' : 'Schemes'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* ------------------------------------------------------------- */}
      {/* TAB 1: CLUSTER RFQS (Buyer Demand Received)                   */}
      {/* ------------------------------------------------------------- */}
      {mainTab === 'rfqs' && (
        <View style={{ flex: 1 }}>
          {loadingRfqs ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color={COLORS.terracotta} />
              <Text style={styles.loadingText}>Loading cluster requests...</Text>
            </View>
          ) : clusterRfqs.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={{ fontSize: 40, marginBottom: 8 }}>📋</Text>
              <Text style={styles.emptyTitle}>
                {selectedLanguage === 'ta' ? 'புதிய கிளஸ்டர் தேவைகள் இல்லை' : selectedLanguage === 'hi' ? 'फिलहाल कोई नई मांग नहीं है' : 'No RFQs in your cluster yet'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {selectedLanguage === 'ta'
                  ? 'வாங்குபவர்கள் உங்கள் கைவினைப் பகுதிக்கு மொத்த தேவைகளை அனுப்பும்போது அவை இங்கே தோன்றும்.'
                  : selectedLanguage === 'hi'
                    ? 'जब थोक खरीदार आपके शिल्प क्लस्टर के लिए मांग भेजेंगे, तो आपको यहाँ सूचित किया जाएगा।'
                    : 'When wholesale buyers post bulk inquiries for your craft cluster, they will appear here.'}
              </Text>
            </View>
          ) : (
            <FlatList
              data={clusterRfqs}
              keyExtractor={(item) => item.id}
              refreshControl={
                <RefreshControl
                  refreshing={refreshingRfqs}
                  onRefresh={() => {
                    setRefreshingRfqs(true);
                    fetchClusterRFQs();
                  }}
                  colors={[COLORS.terracotta]}
                />
              }
              contentContainerStyle={styles.listContent}
              renderItem={({ item }) => {
                const hasQuoted = Boolean(item.myQuote);
                const isAccepted = item.myQuote?.status === 'accepted';
                const isRejected = item.myQuote?.status === 'rejected';

                return (
                  <View
                    style={[
                      styles.rfqCard,
                      isAccepted && styles.rfqCardAccepted,
                    ]}
                  >
                    <View style={styles.rfqCardTop}>
                      <UserAvatar
                        avatarUrl={item.buyerAvatarUrl}
                        name={item.buyerName}
                        role="buyer"
                        size={36}
                      />
                      <View style={{ flex: 1, marginHorizontal: 8 }}>
                        <Text style={styles.rfqBuyerText}>
                          Buyer: <Text style={styles.rfqBuyerName}>{item.buyerName}</Text> ({item.buyerLocation})
                        </Text>
                        <Text style={styles.rfqTitle}>{item.title}</Text>
                      </View>
                      <View style={styles.clusterBadge}>
                        <Text style={styles.clusterBadgeText}>📍 {item.cluster}</Text>
                      </View>
                    </View>

                    {/* Metadata Pill Row */}
                    <View style={styles.rfqMetaRow}>
                      <View style={styles.rfqMetaItem}>
                        <Text style={styles.metaLabel}>Order Volume</Text>
                        <Text style={styles.metaVal}>{item.qty} units</Text>
                      </View>
                      <View style={styles.rfqMetaItem}>
                        <Text style={styles.metaLabel}>Target Unit Budget</Text>
                        <Text style={styles.metaVal}>
                          {item.targetPrice > 0 ? formatCurrency(item.targetPrice, selectedLanguage) : 'Competitive'}
                        </Text>
                      </View>
                      <View style={styles.rfqMetaItem}>
                        <Text style={styles.metaLabel}>Required By</Text>
                        <Text style={styles.metaVal}>{item.neededBy}</Text>
                      </View>
                    </View>

                    {item.specifications ? (
                      <View style={styles.specsBox}>
                        <Text style={styles.specsText}>"{item.specifications}"</Text>
                      </View>
                    ) : null}

                    {/* Quote Status Banner (if already submitted) */}
                    {hasQuoted ? (
                      <View
                        style={[
                          styles.myQuoteBanner,
                          isAccepted
                            ? styles.bannerAccepted
                            : isRejected
                              ? styles.bannerRejected
                              : styles.bannerSubmitted,
                        ]}
                      >
                        <Text style={styles.myQuoteBannerTitle}>
                          {isAccepted
                            ? '🎉 YOUR QUOTATION WAS ACCEPTED!'
                            : isRejected
                              ? '✕ Quotation was declined'
                              : '✓ YOUR QUOTATION IS SUBMITTED'}
                        </Text>
                        <Text style={styles.myQuoteBannerDetails}>
                          Quoted: ₹{item.myQuote?.unitPrice}/unit • Total: ₹{(item.myQuote?.unitPrice || 0) * (item.myQuote?.qty || 1)} • Lead: {item.myQuote?.leadTimeDays} days
                        </Text>
                      </View>
                    ) : null}

                    {/* Actions */}
                    <View style={styles.rfqActionRow}>
                      <TouchableOpacity
                        style={styles.messageBuyerBtn}
                        onPress={() => handleMessageBuyer(item)}
                      >
                        <Text style={styles.messageBuyerText}>💬 Message Buyer</Text>
                      </TouchableOpacity>

                      {!hasQuoted && item.status !== 'accepted' && (
                        <TouchableOpacity
                          style={styles.submitQuoteBtn}
                          onPress={() => handleOpenQuoteModal(item)}
                        >
                          <Text style={styles.submitQuoteText}>Submit Quotation ✍️</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                );
              }}
            />
          )}
        </View>
      )}

      {/* ------------------------------------------------------------- */}
      {/* TAB 2: COOPERATIVE BULK ORDERS & SHARES                       */}
      {/* ------------------------------------------------------------- */}
      {mainTab === 'cooperative' && (
        <ScrollView
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshingCoop}
              onRefresh={() => {
                setRefreshingCoop(true);
                fetchCooperativeShares();
              }}
              colors={[COLORS.deepGreen]}
            />
          }
        >
          {/* Header Explanation Banner */}
          <View style={styles.coopBanner}>
            <Text style={styles.coopBannerTitle}>🤝 Cooperative Cluster Fulfillment</Text>
            <Text style={styles.coopBannerDesc}>
              {selectedLanguage === 'ta'
                ? 'பெரிய அளவிலான மொத்த ஆர்டர்களை உங்கள் கிளஸ்டர் கைவினைஞர்களுடன் இணைந்து தயாரித்து பயனடையுங்கள்.'
                : selectedLanguage === 'hi'
                ? 'बड़े थोक ऑर्डर को अपने शिल्प समूह/क्लस्टर के साथ मिलकर तैयार करें और आय बढ़ाएं।'
                : 'Fulfill large wholesale volumes collaboratively with other artisans in your craft SHG or cluster.'}
            </Text>
          </View>

          {loadingCoop ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color={COLORS.deepGreen} />
              <Text style={styles.loadingText}>Loading cooperative orders...</Text>
            </View>
          ) : coopShares.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={{ fontSize: 40, marginBottom: 8 }}>🤝</Text>
              <Text style={styles.emptyTitle}>No cooperative orders active</Text>
              <Text style={styles.emptySubtitle}>
                When buyers place cooperative cluster orders, your studio share will appear here.
              </Text>
            </View>
          ) : (
            coopShares.map((item) => {
              const isPending = item.status === 'pending';
              const isAccepted = item.status === 'accepted';
              const isInProd = item.status === 'in_production';
              const isCompleted = item.status === 'completed';
              const isUpdating = updatingShareId === item.share_id;

              return (
                <View key={item.share_id} style={styles.coopCard}>
                  {/* Card Header */}
                  <View style={styles.coopCardHeader}>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <View style={styles.groupBadge}>
                        <Text style={styles.groupBadgeText}>📍 {item.group_name}</Text>
                      </View>
                      <Text style={styles.coopOrderTitle}>{item.title}</Text>
                      <Text style={styles.coopCraftType}>Craft: {item.craft_type}</Text>
                    </View>
                    <View
                      style={[
                        styles.shareStatusBadge,
                        isCompleted
                          ? styles.statusCompletedBadge
                          : isInProd || isAccepted
                          ? styles.statusActiveBadge
                          : styles.statusPendingBadge,
                      ]}
                    >
                      <Text
                        style={[
                          styles.shareStatusText,
                          isCompleted
                            ? styles.statusCompletedText
                            : isInProd || isAccepted
                            ? styles.statusActiveText
                            : styles.statusPendingText,
                        ]}
                      >
                        {isCompleted
                          ? '✓ Completed'
                          : isInProd
                          ? '⚙️ In Prod'
                          : isAccepted
                          ? '✓ Accepted'
                          : '⏳ Pending'}
                      </Text>
                    </View>
                  </View>

                  {/* Volume Allocation & Earnings Grid */}
                  <View style={styles.coopGrid}>
                    <View style={styles.coopGridItem}>
                      <Text style={styles.coopGridLabel}>Your Share:</Text>
                      <Text style={styles.coopGridValue}>
                        {item.allocated_qty} <Text style={{ fontSize: 11, fontWeight: '400', color: COLORS.textMuted }}>/ {item.total_order_qty}</Text>
                      </Text>
                    </View>
                    <View style={styles.coopGridItem}>
                      <Text style={styles.coopGridLabel}>Unit Price:</Text>
                      <Text style={styles.coopGridValue}>
                        {formatCurrency(item.target_price_unit, selectedLanguage)}
                      </Text>
                    </View>
                    <View style={styles.coopGridItem}>
                      <Text style={styles.coopGridLabel}>Total Payout:</Text>
                      <Text style={[styles.coopGridValue, { color: COLORS.deepGreen }]}>
                        {formatCurrency(item.share_amount, selectedLanguage)}
                      </Text>
                    </View>
                    <View style={styles.coopGridItem}>
                      <Text style={styles.coopGridLabel}>Delivery Date:</Text>
                      <Text style={styles.coopGridValue}>{item.delivery_date}</Text>
                    </View>
                  </View>

                  {/* Production Progress Bar (if accepted or in production) */}
                  {(isAccepted || isInProd || isCompleted) && (
                    <View style={styles.coopProgressBox}>
                      <View style={styles.progressHeaderRow}>
                        <Text style={styles.progressLabel}>Manufacturing Progress:</Text>
                        <Text style={styles.progressPercent}>{item.progress_pct}%</Text>
                      </View>
                      <View style={styles.progressBarTrack}>
                        <View style={[styles.progressBarFill, { width: `${Math.max(item.progress_pct, 4)}%` }]} />
                      </View>

                      {/* Fast Milestone Stepper Buttons */}
                      <View style={styles.milestonesRow}>
                        {[25, 50, 75, 100].map((step) => (
                          <TouchableOpacity
                            key={step}
                            style={[
                              styles.milestoneBtn,
                              item.progress_pct >= step && styles.milestoneBtnDone,
                            ]}
                            onPress={() => handleUpdateProgress(item, step)}
                            disabled={isUpdating}
                          >
                            <Text
                              style={[
                                styles.milestoneBtnText,
                                item.progress_pct >= step && styles.milestoneBtnTextDone,
                              ]}
                            >
                              {step === 25 ? '25%' : step === 50 ? '50%' : step === 75 ? '75%' : '100%'}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  )}

                  {/* Pending Decision Action Buttons */}
                  {isPending && (
                    <View style={styles.coopActionRow}>
                      <TouchableOpacity
                        style={styles.acceptShareBtn}
                        onPress={() => handleAcceptShare(item)}
                        disabled={isUpdating}
                      >
                        {isUpdating ? (
                          <ActivityIndicator size="small" color="#FFF" />
                        ) : (
                          <Text style={styles.acceptShareBtnText}>
                            ✓ Accept Share ({item.allocated_qty} units)
                          </Text>
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.rejectShareBtn}
                        onPress={() => handleRejectShare(item)}
                        disabled={isUpdating}
                      >
                        <Text style={styles.rejectShareBtnText}>✕ Decline</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      {/* ------------------------------------------------------------- */}
      {/* TAB 3: GOVERNMENT SCHEMES & EXHIBITIONS                       */}
      {/* ------------------------------------------------------------- */}
      {mainTab === 'schemes' && (
        <ScrollView contentContainerStyle={styles.listContent}>
          {/* Scheme Filter Chips */}
          <View style={styles.filterRow}>
            {(['all', 'scheme', 'exhibition', 'marketplace'] as const).map((f) => (
              <TouchableOpacity
                key={f}
                style={[styles.filterChip, schemeFilter === f && styles.filterChipActive]}
                onPress={() => setSchemeFilter(f)}
              >
                <Text style={[styles.filterChipText, schemeFilter === f && styles.filterChipTextActive]}>
                  {f === 'all'
                    ? `All (${schemes.length})`
                    : f === 'scheme'
                      ? 'Schemes'
                      : f === 'exhibition'
                        ? 'Exhibitions'
                        : 'Marketplaces'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {loadingSchemes ? (
            <ActivityIndicator size="large" color={COLORS.terracotta} style={{ marginVertical: 30 }} />
          ) : (
            filteredSchemes.map((item) => (
              <View key={item.id} style={styles.schemeCard}>
                <View style={styles.schemeHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.schemeTitle}>{getSchemeTitle(item)}</Text>
                    <Text style={styles.schemeRegion}>📍 {item.region || 'Pan-India'}</Text>
                  </View>
                  <View style={styles.kindBadge}>
                    <Text style={styles.kindBadgeText}>{item.kind.toUpperCase()}</Text>
                  </View>
                </View>

                {item.deadline && (
                  <Text style={styles.schemeDeadline}>
                    ⏳ Deadline: <Text style={{ fontWeight: '700' }}>{item.deadline}</Text>
                  </Text>
                )}

                {item.url && (
                  <TouchableOpacity
                    style={styles.applyBtn}
                    onPress={() => Linking.openURL(item.url!).catch(() => { })}
                  >
                    <Text style={styles.applyBtnText}>Visit Official Portal ↗</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))
          )}
        </ScrollView>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL: SUBMIT QUOTATION FORM                                  */}
      {/* ------------------------------------------------------------- */}
      <Modal
        visible={Boolean(selectedRfqForQuote)}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setSelectedRfqForQuote(null)}
      >
        {selectedRfqForQuote && (
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={styles.modalHeaderTitle}>✍️ Submit Quotation to Buyer</Text>
                <Text style={styles.modalHeaderSub} numberOfLines={1}>
                  {selectedRfqForQuote.title}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setSelectedRfqForQuote(null)}
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalScrollContent}>
              {/* Buyer RFQ Summary Box */}
              <View style={styles.rfqSummaryBox}>
                <Text style={styles.summaryTitle}>Buyer Inquiry Summary</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <UserAvatar
                    avatarUrl={selectedRfqForQuote.buyerAvatarUrl}
                    name={selectedRfqForQuote.buyerName}
                    role="buyer"
                    size={32}
                  />
                  <Text style={styles.summaryLine}>
                    Buyer: <Text style={{ fontWeight: '700' }}>{selectedRfqForQuote.buyerName}</Text> ({selectedRfqForQuote.buyerLocation})
                  </Text>
                </View>
                <Text style={styles.summaryLine}>
                  Requested Volume: <Text style={{ fontWeight: '700' }}>{selectedRfqForQuote.qty} units</Text>
                </Text>
                <Text style={styles.summaryLine}>
                  Buyer Target Price: <Text style={{ fontWeight: '700' }}>{formatCurrency(selectedRfqForQuote.targetPrice, selectedLanguage)}/unit</Text>
                </Text>
                <Text style={styles.summaryLine}>
                  Needed By: <Text style={{ fontWeight: '700' }}>{selectedRfqForQuote.neededBy}</Text>
                </Text>
              </View>

              {/* Quotation Form Inputs */}
              <Text style={styles.formLabel}>Your Quoted Unit Price (₹ per unit) *</Text>
              <TextInput
                style={styles.formInput}
                value={quoteUnitPrice}
                onChangeText={setQuoteUnitPrice}
                keyboardType="numeric"
                placeholder="e.g. 750"
                placeholderTextColor={COLORS.textMuted}
              />

              <Text style={styles.formLabel}>Quantity You Can Supply *</Text>
              <TextInput
                style={styles.formInput}
                value={quoteQty}
                onChangeText={setQuoteQty}
                keyboardType="numeric"
                placeholder={String(selectedRfqForQuote.qty)}
                placeholderTextColor={COLORS.textMuted}
              />

              <Text style={styles.formLabel}>Production Lead Time (Days) *</Text>
              <TextInput
                style={styles.formInput}
                value={quoteLeadDays}
                onChangeText={setQuoteLeadDays}
                keyboardType="numeric"
                placeholder="14"
                placeholderTextColor={COLORS.textMuted}
              />

              <Text style={styles.formLabel}>Notes on Crafting / Production Timeline</Text>
              <TextInput
                style={[styles.formInput, styles.formTextArea]}
                value={quoteNote}
                onChangeText={setQuoteNote}
                multiline
                numberOfLines={3}
                placeholder="Handcrafted on potter wheel, kiln-fired with certified terracotta clay..."
                placeholderTextColor={COLORS.textMuted}
              />

              {/* Total Calculation Preview */}
              {parseFloat(quoteUnitPrice) > 0 && (
                <View style={styles.totalPreviewBox}>
                  <Text style={styles.totalPreviewLabel}>Total Quoted Value:</Text>
                  <Text style={styles.totalPreviewAmount}>
                    {formatCurrency(
                      parseFloat(quoteUnitPrice) * (parseInt(quoteQty, 10) || selectedRfqForQuote.qty),
                      selectedLanguage
                    )}
                  </Text>
                </View>
              )}

              {/* Submit Button */}
              <TouchableOpacity
                style={[styles.modalSubmitBtn, submittingQuote && styles.modalSubmitBtnDisabled]}
                onPress={handleSubmitQuotation}
                disabled={submittingQuote}
              >
                {submittingQuote ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text style={styles.modalSubmitBtnText}>Send Quotation to Buyer 🚀</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        )}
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
  screenTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  screenSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  mainTabRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: SPACING.sm,
  },
  mainTabBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.creamSurface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  mainTabBtnActive: {
    backgroundColor: COLORS.terracotta,
    borderColor: COLORS.terracottaDark,
  },
  mainTabText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  mainTabTextActive: {
    color: '#FFF',
  },
  listContent: {
    padding: SPACING.md,
    gap: SPACING.md,
    paddingBottom: SPACING.xxl,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  loadingText: {
    marginTop: 10,
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    alignItems: 'center',
    margin: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  rfqCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rfqCardAccepted: {
    borderColor: COLORS.actionGreen,
    backgroundColor: '#F7FCF7',
  },
  rfqCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: SPACING.xs,
  },
  rfqBuyerText: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  rfqBuyerName: {
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  rfqTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  clusterBadge: {
    backgroundColor: COLORS.creamMuted,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
  clusterBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.terracottaDark,
  },
  rfqMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: COLORS.creamSurface,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    marginVertical: SPACING.xs,
  },
  rfqMetaItem: {
    flex: 1,
  },
  metaLabel: {
    fontSize: 10,
    color: COLORS.textMuted,
  },
  metaVal: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  specsBox: {
    marginVertical: SPACING.xs,
    padding: SPACING.xs,
    backgroundColor: '#FFF8F4',
    borderRadius: RADIUS.sm,
  },
  specsText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontStyle: 'italic',
  },
  myQuoteBanner: {
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    marginVertical: SPACING.xs,
  },
  bannerSubmitted: {
    backgroundColor: COLORS.creamSurface,
    borderWidth: 1,
    borderColor: COLORS.terracottaLight,
  },
  bannerAccepted: {
    backgroundColor: COLORS.greenSurface,
    borderWidth: 1,
    borderColor: COLORS.actionGreen,
  },
  bannerRejected: {
    backgroundColor: COLORS.actionRedLight,
  },
  myQuoteBannerTitle: {
    fontSize: 11,
    fontWeight: '900',
    color: COLORS.deepGreen,
  },
  myQuoteBannerDetails: {
    fontSize: 12,
    color: COLORS.textPrimary,
    marginTop: 2,
    fontWeight: '600',
  },
  rfqActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  messageBuyerBtn: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.creamMuted,
  },
  messageBuyerText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.deepGreen,
  },
  submitQuoteBtn: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.terracotta,
  },
  submitQuoteText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFF',
  },
  filterRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
    flexWrap: 'wrap',
    marginBottom: SPACING.sm,
  },
  filterChip: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.creamSurface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: {
    backgroundColor: COLORS.terracotta,
    borderColor: COLORS.terracottaDark,
  },
  filterChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  filterChipTextActive: {
    color: '#FFF',
  },
  schemeCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  schemeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: SPACING.xs,
  },
  schemeTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  schemeRegion: {
    fontSize: 12,
    color: COLORS.deepGreen,
    fontWeight: '600',
    marginTop: 2,
  },
  kindBadge: {
    backgroundColor: COLORS.creamMuted,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  kindBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.textSecondary,
  },
  schemeDeadline: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginVertical: 4,
  },
  applyBtn: {
    marginTop: SPACING.xs,
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.deepGreen,
  },
  applyBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFF',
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
  modalHeaderSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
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
  modalScrollContent: {
    padding: SPACING.md,
    paddingBottom: SPACING.xxl,
  },
  rfqSummaryBox: {
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  summaryTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.terracottaDark,
    marginBottom: 6,
  },
  summaryLine: {
    fontSize: 13,
    color: COLORS.textPrimary,
    marginVertical: 2,
  },
  formLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: SPACING.sm,
    marginBottom: 4,
  },
  formInput: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  formTextArea: {
    minHeight: 70,
    textAlignVertical: 'top',
  },
  totalPreviewBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: COLORS.greenSurface,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    marginVertical: SPACING.md,
  },
  totalPreviewLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.deepGreen,
  },
  totalPreviewAmount: {
    fontSize: 18,
    fontWeight: '900',
    color: COLORS.deepGreen,
  },
  modalSubmitBtn: {
    backgroundColor: COLORS.terracotta,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    marginTop: SPACING.sm,
  },
  modalSubmitBtnDisabled: {
    opacity: 0.6,
  },
  modalSubmitBtnText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '800',
  },
  coopBanner: {
    backgroundColor: '#F0F9F4',
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#34A853',
    marginBottom: SPACING.md,
  },
  coopBannerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#137333',
  },
  coopBannerDesc: {
    fontSize: 12,
    color: COLORS.textMuted,
    lineHeight: 17,
    marginTop: 4,
  },
  coopCard: {
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  coopCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  groupBadge: {
    backgroundColor: COLORS.creamMuted,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.xs,
    alignSelf: 'flex-start',
    marginBottom: 4,
  },
  groupBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  coopOrderTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  coopCraftType: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  shareStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.xs,
  },
  statusPendingBadge: {
    backgroundColor: '#FFF3E0',
  },
  statusPendingText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#E65100',
  },
  statusActiveBadge: {
    backgroundColor: '#E8F5E9',
  },
  statusActiveText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2E7D32',
  },
  statusCompletedBadge: {
    backgroundColor: '#E3F2FD',
  },
  statusCompletedText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1565C0',
  },
  shareStatusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  coopGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: '#FAF7F2',
    padding: SPACING.sm,
    borderRadius: RADIUS.sm,
    marginVertical: 8,
  },
  coopGridItem: {
    flex: 1,
    minWidth: '45%',
  },
  coopGridLabel: {
    fontSize: 10,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  coopGridValue: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  coopProgressBox: {
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  progressHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  progressLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  progressPercent: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  progressBarTrack: {
    height: 8,
    backgroundColor: COLORS.border,
    borderRadius: 4,
    overflow: 'hidden',
    marginVertical: 4,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: COLORS.deepGreen,
    borderRadius: 4,
  },
  milestonesRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 6,
  },
  milestoneBtn: {
    flex: 1,
    backgroundColor: COLORS.creamMuted,
    paddingVertical: 6,
    alignItems: 'center',
    borderRadius: RADIUS.xs,
    borderWidth: 1,
    borderColor: COLORS.borderDark,
  },
  milestoneBtnDone: {
    backgroundColor: '#E8F5E9',
    borderColor: '#34A853',
  },
  milestoneBtnText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  milestoneBtnTextDone: {
    color: '#137333',
  },
  coopActionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  acceptShareBtn: {
    flex: 2,
    backgroundColor: COLORS.deepGreen,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptShareBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '800',
  },
  rejectShareBtn: {
    flex: 1,
    backgroundColor: COLORS.creamMuted,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderDark,
  },
  rejectShareBtnText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
});
