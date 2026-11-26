import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { supabase } from '@/services/supabase';
import { UserAvatar } from '@/components/UserAvatar';

interface MakerConversationItem {
  id: string;
  buyerId: string;
  buyerName: string;
  buyerLocation: string;
  buyerAvatarUrl?: string | null;
  productId?: string;
  productTitle?: string;
  lastMessageText: string;
  lastMessageTime: string;
  unreadCount: number;
}

interface ChatMessage {
  id: string;
  sender_id: string;
  sender: 'artisan' | 'buyer';
  text: string;
  translatedText?: string;
  isAudio?: boolean;
  time: string;
  read: boolean;
}

export default function ArtisanMessagesScreen() {
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage) || 'en';
  const user = useAuthStore((state) => state.user);
  const isGuest = useAuthStore((state) => state.isGuest);

  const params = useLocalSearchParams<{
    conversationId?: string;
    buyerId?: string;
    buyerName?: string;
  }>();

  // State: Conversation List (Inbox) vs Active Thread
  const [conversations, setConversations] = useState<MakerConversationItem[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<MakerConversationItem | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [refreshingList, setRefreshingList] = useState(false);
  const [sending, setSending] = useState(false);

  const flatListRef = useRef<FlatList>(null);

  // 1. Fetch Conversations for Maker
  const fetchConversations = useCallback(async () => {
    if (!user?.id || isGuest) {
      setConversations([]);
      setLoadingList(false);
      setRefreshingList(false);
      return;
    }

    try {
      const { data: convData, error: convErr } = await supabase
        .from('conversations')
        .select(`
          id,
          buyer_id,
          product_id,
          created_at,
          updated_at,
          buyer:profiles!conversations_buyer_id_fkey(id, full_name, state, district, avatar_url),
          product:products(id, title)
        `)
        .eq('artisan_id', user.id)
        .order('updated_at', { ascending: false });

      if (convErr || !convData) {
        setConversations([]);
        return;
      }

      const items: MakerConversationItem[] = await Promise.all(
        convData.map(async (row: any) => {
          const buy = Array.isArray(row.buyer) ? row.buyer[0] : row.buyer;
          const prod = Array.isArray(row.product) ? row.product[0] : row.product;

          // Last message
          const { data: lastMsg } = await supabase
            .from('messages')
            .select('id, body, created_at, audio_path')
            .eq('conversation_id', row.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

          // Unread count
          const { count: unread } = await supabase
            .from('messages')
            .select('*', { count: 'exact', head: true })
            .eq('conversation_id', row.id)
            .neq('sender_id', user.id)
            .is('read_at', null);

          let prodTitle = '';
          if (prod?.title) {
            prodTitle = typeof prod.title === 'object' ? prod.title?.en || prod.title?.hi || '' : String(prod.title);
          }

          const rawTime = lastMsg?.created_at || row.updated_at || row.created_at;
          const displayTime = rawTime
            ? new Date(rawTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : '';

          return {
            id: row.id,
            buyerId: row.buyer_id,
            buyerName: buy?.full_name || 'Wholesale Buyer',
            buyerLocation: `${buy?.district || ''}${buy?.district && buy?.state ? ', ' : ''}${buy?.state || 'India'}`,
            buyerAvatarUrl: buy?.avatar_url || null,
            productId: row.product_id || undefined,
            productTitle: prodTitle,
            lastMessageText: lastMsg?.body || (lastMsg?.audio_path ? '🎤 Voice Note' : 'Inquiry initiated'),
            lastMessageTime: displayTime,
            unreadCount: unread || 0,
          };
        })
      );

      setConversations(items);
    } catch (err) {
      console.warn('Failed to fetch maker conversations:', err);
    } finally {
      setLoadingList(false);
      setRefreshingList(false);
    }
  }, [user?.id, isGuest]);

  // Initial Load & Realtime subscription on inbox
  useEffect(() => {
    fetchConversations();

    if (!user?.id || isGuest) return;

    // Clean up any stale existing inbox channels for this user before creating a fresh subscription
    const existingInboxChannels = supabase
      .getChannels()
      .filter((ch) => ch.topic.includes(`artisan_inbox:${user.id}`));
    existingInboxChannels.forEach((ch) => {
      try {
        supabase.removeChannel(ch);
      } catch {
        // Safe channel teardown
      }
    });

    const inboxChannelName = `artisan_inbox:${user.id}:${Date.now()}`;
    const channel = supabase
      .channel(inboxChannelName)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages' },
        () => {
          fetchConversations();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'conversations', filter: `artisan_id=eq.${user.id}` },
        () => {
          fetchConversations();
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
  }, [user?.id, isGuest, fetchConversations]);

  // 2. Handle param deep-link (from notification or orders)
  useEffect(() => {
    if (!user?.id || isGuest) return;

    async function resolveParamConversation() {
      if (params.conversationId) {
        const found = conversations.find((c) => c.id === params.conversationId);
        if (found) {
          setSelectedConversation(found);
        } else {
          const { data: convRow } = await supabase
            .from('conversations')
            .select(`
              id,
              buyer_id,
              product_id,
              buyer:profiles!conversations_buyer_id_fkey(id, full_name, state, district, avatar_url),
              product:products(id, title)
            `)
            .eq('id', params.conversationId)
            .maybeSingle();

          if (convRow) {
            const buy = Array.isArray(convRow.buyer) ? convRow.buyer[0] : convRow.buyer;
            setSelectedConversation({
              id: convRow.id,
              buyerId: convRow.buyer_id,
              buyerName: buy?.full_name || params.buyerName || 'Buyer',
              buyerLocation: `${buy?.district || ''}, ${buy?.state || ''}`,
              buyerAvatarUrl: buy?.avatar_url || null,
              productId: convRow.product_id,
              lastMessageText: '',
              lastMessageTime: 'Just now',
              unreadCount: 0,
            });
          }
        }
      } else if (params.buyerId && user?.id) {
        const { data: existing } = await supabase
          .from('conversations')
          .select('id')
          .eq('artisan_id', user.id)
          .eq('buyer_id', params.buyerId)
          .maybeSingle();

        if (existing?.id) {
          const found = conversations.find((c) => c.id === existing.id);
          if (found) {
            setSelectedConversation(found);
          } else {
            const { data: buyProf } = await supabase
              .from('profiles')
              .select('full_name, avatar_url, state, district')
              .eq('id', params.buyerId)
              .maybeSingle();

            setSelectedConversation({
              id: existing.id,
              buyerId: params.buyerId,
              buyerName: buyProf?.full_name || params.buyerName || 'Buyer',
              buyerLocation: `${buyProf?.district || ''}, ${buyProf?.state || ''}`,
              buyerAvatarUrl: buyProf?.avatar_url || null,
              lastMessageText: '',
              lastMessageTime: 'Just now',
              unreadCount: 0,
            });
          }
        }
      }
    }

    resolveParamConversation();
  }, [params.conversationId, params.buyerId, user?.id, isGuest]);

  // 3. Fetch Messages for active thread & mark unread as read
  const fetchMessagesForThread = useCallback(async (convId: string) => {
    if (!user?.id) return;
    setLoadingMessages(true);
    try {
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', convId)
        .order('created_at', { ascending: true });

      if (!error && data) {
        const mapped: ChatMessage[] = data.map((m: any) => ({
          id: m.id,
          sender_id: m.sender_id,
          sender: m.sender_id === user.id ? 'artisan' : 'buyer',
          text: m.body || '',
          translatedText: typeof m.translations === 'object' ? m.translations?.[selectedLanguage] : undefined,
          isAudio: Boolean(m.audio_path),
          time: m.created_at ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now',
          read: Boolean(m.read_at),
        }));
        setMessages(mapped);

        // Mark unread messages sent by buyer as read
        await supabase
          .from('messages')
          .update({ read_at: new Date().toISOString() })
          .eq('conversation_id', convId)
          .neq('sender_id', user.id)
          .is('read_at', null);

        // Update list unread counter
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c))
        );
      }
    } catch (err) {
      console.warn('Error loading artisan thread messages:', err);
    } finally {
      setLoadingMessages(false);
    }
  }, [user?.id, selectedLanguage]);

  useEffect(() => {
    if (!selectedConversation?.id) {
      setMessages([]);
      return;
    }

    fetchMessagesForThread(selectedConversation.id);

    // Live subscription for active thread - ensure previous thread channels are cleanly dismantled
    const existingThreadChannels = supabase
      .getChannels()
      .filter((ch) => ch.topic.includes(`artisan_thread_${selectedConversation.id}`));
    existingThreadChannels.forEach((ch) => {
      try {
        supabase.removeChannel(ch);
      } catch {
        // Safe channel teardown
      }
    });

    const threadChannelName = `artisan_thread_${selectedConversation.id}_${Date.now()}`;
    const threadChannel = supabase
      .channel(threadChannelName)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${selectedConversation.id}`,
        },
        async (payload) => {
          const row = payload.new as any;
          if (row) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === row.id)) return prev;
              return [
                ...prev,
                {
                  id: row.id,
                  sender_id: row.sender_id,
                  sender: row.sender_id === user?.id ? 'artisan' : 'buyer',
                  text: row.body || '',
                  translatedText: typeof row.translations === 'object' ? row.translations?.[selectedLanguage] : undefined,
                  isAudio: Boolean(row.audio_path),
                  time: row.created_at ? new Date(row.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now',
                  read: Boolean(row.read_at),
                },
              ];
            });

            // Mark received as read
            if (row.sender_id !== user?.id) {
              await supabase
                .from('messages')
                .update({ read_at: new Date().toISOString() })
                .eq('id', row.id);
            }
          }
        }
      )
      .subscribe();

    return () => {
      try {
        supabase.removeChannel(threadChannel);
      } catch {
        // Safe teardown
      }
    };
  }, [selectedConversation?.id, fetchMessagesForThread, user?.id, selectedLanguage]);

  // 4. Send Reply Handler
  const handleSendMessage = async () => {
    if (!inputText.trim() || !selectedConversation || !user?.id) return;
    speechService.triggerHaptic('light');

    const replyText = inputText.trim();
    setInputText('');
    setSending(true);

    try {
      const { data, error } = await supabase
        .from('messages')
        .insert({
          conversation_id: selectedConversation.id,
          sender_id: user.id,
          body: replyText,
          original_lang: selectedLanguage,
        })
        .select()
        .single();

      if (error) throw error;

      if (data) {
        const currentSenderId = user.id;
        setMessages((prev) => {
          if (prev.some((m) => m.id === data.id)) return prev;
          return [
            ...prev,
            {
              id: data.id,
              sender_id: currentSenderId,
              sender: 'artisan',
              text: replyText,
              time: 'Just now',
              read: false,
            },
          ];
        });
      }

      setConversations((prev) =>
        prev.map((c) =>
          c.id === selectedConversation.id
            ? { ...c, lastMessageText: replyText, lastMessageTime: 'Just now' }
            : c
        )
      );

      // Dispatch real-time notification to buyer
      if (selectedConversation.buyerId) {
        try {
          const senderName = user.user_metadata?.full_name || 'Master Artisan';
          await supabase.from('notifications').insert({
            user_id: selectedConversation.buyerId,
            type: 'new_message',
            payload: {
              conversation_id: selectedConversation.id,
              sender_id: user.id,
              sender_name: senderName,
              message: replyText,
              title: `New message from ${senderName}`,
              body: replyText,
              created_at: new Date().toISOString(),
            },
          });
        } catch (notifErr) {
          console.warn('Non-blocking notification dispatch error:', notifErr);
        }
      }
    } catch (err) {
      console.warn('Failed to reply as maker:', err);
    } finally {
      setSending(false);
    }
  };

  const handleSpeak = (text: string) => {
    speechService.triggerHaptic('light');
    speechService.speak(text, selectedLanguage);
  };

  // -------------------------------------------------------------
  // RENDER: INBOX LIST (When no conversation is selected)
  // -------------------------------------------------------------
  if (!selectedConversation) {
    const screenSpeech =
      selectedLanguage === 'ta'
        ? 'வாங்குபவர் செய்திகள். உங்களுக்கு வந்துள்ள நேரடி விசாரணைகள் மற்றும் உரையாடல்கள் இங்கே பட்டியலிடப்பட்டுள்ளன.'
        : selectedLanguage === 'hi'
          ? 'खरीदार संदेश सूची। आपके शिल्प के लिए खरीदारों से आए सभी संवाद यहाँ देखें।'
          : 'Artisan Inbox. Buyer inquiries and active order discussions.';

    return (
      <View style={styles.container}>
        <View style={styles.inboxHeader}>
          <View>
            <Text style={styles.inboxTitle}>
              {selectedLanguage === 'ta' ? 'வாங்குபவர் செய்திகள்' : selectedLanguage === 'hi' ? 'खरीदार संवाद' : 'Buyer Inquiries'}
            </Text>
            <Text style={styles.inboxSub}>
              {selectedLanguage === 'ta'
                ? 'வாங்குபவர்களிடமிருந்து நேரடி விசாரணைகள்'
                : selectedLanguage === 'hi'
                  ? 'थोक खरीदारों के सीधे संदेश और पूछताछ'
                  : 'Direct messages and inquiries from buyers'}
            </Text>
          </View>
          <SpeakScreenButton textToSpeak={screenSpeech} variant="header" />
        </View>

        {loadingList ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={COLORS.terracotta} />
            <Text style={styles.loadingText}>Loading...</Text>
          </View>
        ) : conversations.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyIcon}>💬</Text>
            <Text style={styles.emptyTitle}>
              {selectedLanguage === 'ta' ? 'செய்திகள் எதுவும் இல்லை' : selectedLanguage === 'hi' ? 'कोई संदेश उपलब्ध नहीं है' : 'No buyer inquiries yet'}
            </Text>
            <Text style={styles.emptySub}>
              {selectedLanguage === 'ta'
                ? 'வாங்குபவர்கள் உங்கள் கைவினைப் பொருட்கள் குறித்து விசாரிக்கும் போது செய்திகள் இங்கு வரும்.'
                : selectedLanguage === 'hi'
                  ? 'जब खरीदार आपके उत्पादों के बारे में पूछताछ करेंगे, तो संदेश यहाँ दिखाई देंगे।'
                  : 'When buyers inquire about your craft pieces or submit RFQs, conversations will appear here.'}
            </Text>
          </View>
        ) : (
          <FlatList
            data={conversations}
            keyExtractor={(item) => item.id}
            refreshControl={
              <RefreshControl
                refreshing={refreshingList}
                onRefresh={() => {
                  setRefreshingList(true);
                  fetchConversations();
                }}
                colors={[COLORS.terracotta]}
              />
            }
            contentContainerStyle={styles.inboxList}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[styles.convCard, item.unreadCount > 0 && styles.convCardUnread]}
                onPress={() => setSelectedConversation(item)}
                activeOpacity={0.7}
              >
                <UserAvatar
                  avatarUrl={item.buyerAvatarUrl}
                  name={item.buyerName}
                  role="buyer"
                  size={46}
                />

                <View style={styles.convDetails}>
                  <View style={styles.convTopRow}>
                    <Text style={[styles.partnerName, item.unreadCount > 0 && styles.textBold]} numberOfLines={1}>
                      {item.buyerName}
                    </Text>
                    <Text style={styles.timeText}>{item.lastMessageTime}</Text>
                  </View>

                  <Text style={styles.clusterText} numberOfLines={1}>
                    📍 {item.buyerLocation}
                  </Text>

                  {item.productTitle ? (
                    <Text style={styles.productSnippet} numberOfLines={1}>
                      🏷️ {item.productTitle}
                    </Text>
                  ) : null}

                  <Text
                    style={[styles.lastMsgText, item.unreadCount > 0 && styles.lastMsgUnread]}
                    numberOfLines={1}
                  >
                    {item.lastMessageText}
                  </Text>
                </View>

                {item.unreadCount > 0 && (
                  <View style={styles.unreadBadge}>
                    <Text style={styles.unreadBadgeText}>{item.unreadCount}</Text>
                  </View>
                )}
              </TouchableOpacity>
            )}
          />
        )}
      </View>
    );
  }

  // -------------------------------------------------------------
  // RENDER: ACTIVE CONVERSATION THREAD
  // -------------------------------------------------------------
  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      {/* Thread Top Bar */}
      <View style={styles.threadTopBar}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => setSelectedConversation(null)}
          accessibilityLabel="Back to all inquiries"
        >
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>

        <View style={styles.threadPartnerInfo}>
          <UserAvatar
            avatarUrl={selectedConversation.buyerAvatarUrl}
            name={selectedConversation.buyerName}
            role="buyer"
            size={36}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.threadPartnerName} numberOfLines={1}>
              {selectedConversation.buyerName}
            </Text>
            <Text style={styles.threadPartnerSub} numberOfLines={1}>
              {selectedConversation.buyerLocation} • Buyer Online 🟢
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.audioReadBtn}
          onPress={() =>
            handleSpeak(
              `Buyer: ${selectedConversation.buyerName}. Location: ${selectedConversation.buyerLocation}.`
            )
          }
          accessibilityLabel="Read buyer details aloud"
        >
          <Text style={{ fontSize: 18 }}>🔊</Text>
        </TouchableOpacity>
      </View>

      {/* Product Reference Banner */}
      {selectedConversation.productTitle ? (
        <View style={styles.productBanner}>
          <Text style={styles.productBannerIcon}>🏺</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.productBannerLabel}>
              {selectedLanguage === 'ta' ? 'விசாரணை பொருள்:' : selectedLanguage === 'hi' ? 'पूछताछ उत्पाद:' : 'Inquiry Craft:'}
            </Text>
            <Text style={styles.productBannerTitle} numberOfLines={1}>
              {selectedConversation.productTitle}
            </Text>
          </View>
        </View>
      ) : null}

      {/* Messages Stream */}
      {loadingMessages ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={COLORS.terracotta} />
        </View>
      ) : messages.length === 0 ? (
        <View style={styles.emptyThreadBox}>
          <Text style={{ fontSize: 36, marginBottom: 8 }}>🤝</Text>
          <Text style={styles.emptyThreadTitle}>
            Respond to {selectedConversation.buyerName}
          </Text>
          <Text style={styles.emptyThreadSub}>
            Speak or type your reply below. Automatic translation is active.
          </Text>
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.messagesList}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
          renderItem={({ item }) => {
            const isMaker = item.sender === 'artisan';
            return (
              <View
                style={[
                  styles.msgRow,
                  isMaker ? styles.msgRowSent : styles.msgRowReceived,
                ]}
              >
                <View
                  style={[
                    styles.msgBubble,
                    isMaker ? styles.bubbleSent : styles.bubbleReceived,
                  ]}
                >
                  <Text style={[styles.msgText, isMaker ? styles.textSent : styles.textReceived]}>
                    {item.text}
                  </Text>

                  {item.translatedText ? (
                    <Text style={styles.translatedSubText}>
                      🔄 {item.translatedText}
                    </Text>
                  ) : null}

                  <View style={styles.msgFooter}>
                    <Text style={[styles.msgTime, isMaker ? styles.timeSent : styles.timeReceived]}>
                      {item.time}
                    </Text>
                    {isMaker && (
                      <Text style={styles.readTicks}>
                        {item.read ? ' ✓✓' : ' ✓'}
                      </Text>
                    )}
                    <TouchableOpacity
                      onPress={() => handleSpeak(item.translatedText || item.text)}
                      style={styles.speakerMini}
                    >
                      <Text style={{ fontSize: 12 }}>🔊</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          }}
        />
      )}

      {/* Input Bar */}
      <View style={styles.inputBar}>
        <TextInput
          style={styles.textInput}
          placeholder={
            selectedLanguage === 'ta'
              ? 'பதிலை தட்டச்சு செய்க...'
              : selectedLanguage === 'hi'
                ? 'उत्तर लिखें...'
                : 'Reply to buyer in your language...'
          }
          placeholderTextColor={COLORS.textMuted}
          value={inputText}
          onChangeText={setInputText}
          multiline
        />

        <TouchableOpacity
          style={[styles.sendBtn, !inputText.trim() && styles.sendBtnDisabled]}
          onPress={handleSendMessage}
          disabled={!inputText.trim() || sending}
        >
          {sending ? (
            <ActivityIndicator size="small" color="#FFF" />
          ) : (
            <Text style={styles.sendBtnText}>➤</Text>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  inboxHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  inboxTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  inboxSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  inboxList: {
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  convCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  convCardUnread: {
    backgroundColor: COLORS.creamSurface,
    borderColor: COLORS.terracottaLight,
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
  },
  avatarText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '800',
  },
  convDetails: {
    flex: 1,
  },
  convTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  partnerName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
    flex: 1,
    marginRight: 6,
  },
  textBold: {
    fontWeight: '900',
    color: COLORS.terracottaDark,
  },
  timeText: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  clusterText: {
    fontSize: 11,
    color: COLORS.deepGreen,
    marginBottom: 2,
    fontWeight: '600',
  },
  productSnippet: {
    fontSize: 11,
    color: COLORS.terracottaDark,
    marginBottom: 2,
    fontWeight: '600',
  },
  lastMsgText: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  lastMsgUnread: {
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  unreadBadge: {
    backgroundColor: COLORS.actionRed,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    marginLeft: SPACING.sm,
  },
  unreadBadgeText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '800',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 10,
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  emptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: SPACING.sm,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: SPACING.xs,
  },
  emptySub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  threadTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.creamMuted,
    marginRight: SPACING.sm,
  },
  backBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.terracottaDark,
  },
  threadPartnerInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  threadPartnerName: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  threadPartnerSub: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  audioReadBtn: {
    padding: 6,
  },
  productBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.creamSurface,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  productBannerIcon: {
    fontSize: 20,
    marginRight: 8,
  },
  productBannerLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  productBannerTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.terracottaDark,
  },
  messagesList: {
    padding: SPACING.md,
    paddingBottom: SPACING.xl,
  },
  msgRow: {
    marginVertical: 4,
    flexDirection: 'row',
  },
  msgRowSent: {
    justifyContent: 'flex-end',
  },
  msgRowReceived: {
    justifyContent: 'flex-start',
  },
  msgBubble: {
    maxWidth: '82%',
    padding: SPACING.sm,
    borderRadius: RADIUS.lg,
  },
  bubbleSent: {
    backgroundColor: COLORS.terracotta,
    borderBottomRightRadius: 2,
  },
  bubbleReceived: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderBottomLeftRadius: 2,
  },
  msgText: {
    fontSize: 14,
    lineHeight: 20,
  },
  textSent: {
    color: COLORS.textInverse,
  },
  textReceived: {
    color: COLORS.textPrimary,
  },
  translatedSubText: {
    fontSize: 12,
    color: COLORS.deepGreen,
    fontStyle: 'italic',
    marginTop: 4,
  },
  msgFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 4,
    gap: 4,
  },
  msgTime: {
    fontSize: 10,
  },
  timeSent: {
    color: 'rgba(255,255,255,0.7)',
  },
  timeReceived: {
    color: COLORS.textMuted,
  },
  readTicks: {
    fontSize: 10,
    color: COLORS.actionGreenLight,
    fontWeight: '800',
  },
  speakerMini: {
    paddingLeft: 4,
  },
  emptyThreadBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  emptyThreadTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  emptyThreadSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 4,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: SPACING.xs,
  },
  textInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 100,
    backgroundColor: COLORS.creamSurface,
    borderRadius: RADIUS.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    fontSize: 14,
    color: COLORS.textPrimary,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    backgroundColor: COLORS.creamMuted,
  },
  sendBtnText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '800',
  },
});
