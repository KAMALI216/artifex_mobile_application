import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Platform,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { Button } from '@/components/Button';
import { UserAvatar } from '@/components/UserAvatar';
import { avatarService } from '@/services/avatarService';
import { safeGoBack } from '@/services/userFriendlyErrors';
import { SUPPORTED_LANGUAGES } from '@/i18n';

function getCraftEmoji(craftType?: string): string {
  const s = (craftType || '').toLowerCase();
  if (s.includes('textile') || s.includes('weaving') || s.includes('loom') || s.includes('saree')) return '🧵';
  if (s.includes('wood') || s.includes('toy') || s.includes('carv')) return '🪵';
  if (s.includes('paint') || s.includes('madhubani') || s.includes('art')) return '🎨';
  if (s.includes('metal') || s.includes('dhokra') || s.includes('brass')) return '🔨';
  return '🏺';
}

export default function ArtisanProfileScreen() {
  const { t } = useTranslation(['artisan', 'common']);
  const profile = useAuthStore((state) => state.profile);
  const user = useAuthStore((state) => state.user);
  const isGuest = useAuthStore((state) => state.isGuest);
  const selectedLanguage = useAuthStore((state) => state.selectedLanguage) || 'en';
  const setLanguage = useAuthStore((state) => state.setLanguage);
  const updateProfile = useAuthStore((state) => state.updateProfile);
  const signOut = useAuthStore((state) => state.signOut);

  const [isSigningOut, setIsSigningOut] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [previewPhotoUri, setPreviewPhotoUri] = useState<string | null>(null);

  const artisanName = profile?.full_name || (user?.user_metadata as any)?.full_name || (isGuest ? 'Demo Maker' : 'Artisan');
  const craftType = profile?.craft_type || (isGuest ? 'Traditional Indian Crafts' : 'Not specified');
  const clusterName = profile?.craft_cluster || (profile?.district && profile?.state ? `${profile.district}, ${profile.state}` : profile?.state || (isGuest ? 'Craft Exploration Studio' : 'Not specified'));
  const emailDisplay = profile?.email || user?.email || (isGuest ? 'maker.demo@artifex.guest' : 'Not provided');
  const phoneDisplay = profile?.phone || user?.phone || (isGuest ? '+91 00000 00000' : 'Not provided');
  const stateDisplay = profile?.state || 'Not specified';
  const districtDisplay = profile?.district || 'Not specified';
  const pincodeDisplay = profile?.pincode || 'Not specified';
  const experienceDisplay = profile?.years_experience !== undefined && profile?.years_experience !== null ? `${profile.years_experience} Years` : 'Not specified';
  const bioDisplay = typeof profile?.bio === 'object' && profile?.bio !== null ? (profile.bio as any).en || '' : profile?.bio || '';
  const ratingAvg = profile?.rating_avg ? Number(profile.rating_avg).toFixed(2) : '4.90';
  const ratingCount = profile?.rating_count ? Number(profile.rating_count) : 25;
  const isVerified = profile?.verified !== undefined ? !!profile.verified : true;

  // Form states for profile editing
  const [editName, setEditName] = useState(profile?.full_name || '');
  const [editCraftType, setEditCraftType] = useState(profile?.craft_type || '');
  const [editCluster, setEditCluster] = useState(profile?.craft_cluster || '');
  const [editState, setEditState] = useState(profile?.state || '');
  const [editDistrict, setEditDistrict] = useState(profile?.district || '');
  const [editPincode, setEditPincode] = useState(profile?.pincode || '');
  const [editPhone, setEditPhone] = useState(profile?.phone || '');
  const [editYearsExp, setEditYearsExp] = useState(profile?.years_experience !== undefined ? String(profile.years_experience) : '');
  const [editBio, setEditBio] = useState(bioDisplay);

  // Sync edit states when profile updates
  useEffect(() => {
    if (profile) {
      setEditName(profile.full_name || '');
      setEditCraftType(profile.craft_type || '');
      setEditCluster(profile.craft_cluster || '');
      setEditState(profile.state || '');
      setEditDistrict(profile.district || '');
      setEditPincode(profile.pincode || '');
      setEditPhone(profile.phone || '');
      setEditYearsExp(profile.years_experience !== undefined ? String(profile.years_experience) : '');
      const bioVal = typeof profile.bio === 'object' && profile.bio !== null ? (profile.bio as any).en || '' : profile.bio || '';
      setEditBio(bioVal);
    }
  }, [profile]);

  const handleStartEdit = () => {
    speechService.triggerHaptic('light');
    if (profile) {
      setEditName(profile.full_name || '');
      setEditCraftType(profile.craft_type || '');
      setEditCluster(profile.craft_cluster || '');
      setEditState(profile.state || '');
      setEditDistrict(profile.district || '');
      setEditPincode(profile.pincode || '');
      setEditPhone(profile.phone || '');
      setEditYearsExp(profile.years_experience !== undefined ? String(profile.years_experience) : '');
      const bioVal = typeof profile.bio === 'object' && profile.bio !== null ? (profile.bio as any).en || '' : profile.bio || '';
      setEditBio(bioVal);
    }
    setIsEditing(true);
  };

  const handleSaveProfile = async () => {
    speechService.triggerHaptic('medium');
    setIsSaving(true);

    const res = await updateProfile({
      full_name: editName.trim() || artisanName,
      craft_type: editCraftType.trim() || undefined,
      craft_cluster: editCluster.trim() || undefined,
      state: editState.trim() || undefined,
      district: editDistrict.trim() || undefined,
      pincode: editPincode.trim() || undefined,
      phone: editPhone.trim() || undefined,
      years_experience: editYearsExp.trim() ? parseInt(editYearsExp, 10) : undefined,
      bio: editBio.trim() ? { en: editBio.trim() } : undefined,
    });

    setIsSaving(false);

    if (res.success) {
      speechService.triggerHaptic('success');
      setIsEditing(false);
      setSuccessToast(
        selectedLanguage === 'ta'
          ? 'சுயவிவரம் வெற்றிகரமாக சேமிக்கப்பட்டது!'
          : selectedLanguage === 'hi'
            ? 'आपकी प्रोफ़ाइल डेटाबेस में सफलतापूर्वक अपडेट हो गई!'
            : 'Profile successfully updated and saved in Supabase!'
      );
      setTimeout(() => setSuccessToast(null), 4000);
    } else {
      speechService.triggerHaptic('warning');
      Alert.alert(
        selectedLanguage === 'ta' ? 'பிழை' : selectedLanguage === 'hi' ? 'त्रुटि' : 'Error',
        res.error || 'Failed to update profile in Supabase.'
      );
    }
  };

  const handlePickFromGallery = async () => {
    speechService.triggerHaptic('light');
    setShowPhotoModal(false);
    const result = await avatarService.pickFromGallery();
    if (!result.canceled && result.uri) {
      setPreviewPhotoUri(result.uri);
    } else if (result.error) {
      Alert.alert(
        selectedLanguage === 'ta' ? 'அணுகல் பிழை' : selectedLanguage === 'hi' ? 'अनुमति त्रुटि' : 'Permission Error',
        result.error
      );
    }
  };

  const handleTakePhoto = async () => {
    speechService.triggerHaptic('light');
    setShowPhotoModal(false);
    const result = await avatarService.takePhoto();
    if (!result.canceled && result.uri) {
      setPreviewPhotoUri(result.uri);
    } else if (result.error) {
      Alert.alert(
        selectedLanguage === 'ta' ? 'கேமரா பிழை' : selectedLanguage === 'hi' ? 'कैमरा त्रुटि' : 'Camera Error',
        result.error
      );
    }
  };

  const handleConfirmUpload = async () => {
    if (!previewPhotoUri) return;
    speechService.triggerHaptic('medium');
    setIsUploadingAvatar(true);
    const activeUserId = user?.id || profile?.id || 'guest-artisan';
    const uploadRes = await avatarService.uploadAndSaveAvatar(activeUserId, previewPhotoUri);
    setIsUploadingAvatar(false);
    setPreviewPhotoUri(null);

    if (uploadRes.success) {
      speechService.triggerHaptic('success');
      setSuccessToast(
        selectedLanguage === 'ta'
          ? 'சுயவிவரப் படம் வெற்றிகரமாக புதுப்பிக்கப்பட்டது!'
          : selectedLanguage === 'hi'
            ? 'प्रोफ़ाइल फोटो सफलतापूर्वक अपडेट हो गई!'
            : 'Profile photo successfully updated!'
      );
      setTimeout(() => setSuccessToast(null), 4000);
    } else {
      speechService.triggerHaptic('warning');
      Alert.alert('Upload Error', uploadRes.error || 'Failed to upload photo.');
    }
  };

  const handleRemovePhoto = async () => {
    speechService.triggerHaptic('warning');
    setShowPhotoModal(false);
    setIsUploadingAvatar(true);
    const activeUserId = user?.id || profile?.id || 'guest-artisan';
    const remRes = await avatarService.removeAvatar(activeUserId, profile?.avatar_url);
    setIsUploadingAvatar(false);

    if (remRes.success) {
      speechService.triggerHaptic('success');
      setSuccessToast(
        selectedLanguage === 'ta'
          ? 'சுயவிவரப் படம் நீக்கப்பட்டது (இயல்புநிலை ஐகான் மீட்டமைக்கப்பட்டது).'
          : selectedLanguage === 'hi'
            ? 'प्रोफ़ाइल फ़ोटो हटा दी गई (डिफ़ॉल्ट आइकन रीसेट हो गया)।'
            : 'Profile photo removed (reverted to default avatar).'
      );
      setTimeout(() => setSuccessToast(null), 4000);
    } else {
      Alert.alert('Error', remRes.error || 'Failed to remove photo.');
    }
  };

  const screenSpeech =
    selectedLanguage === 'ta'
      ? `கைவினைஞர் சுயவிவரம் மற்றும் அமைப்புகள். பெயர்: ${artisanName}. கைவினை: ${craftType}. கிளஸ்டர்: ${clusterName}. மொழியை மாற்ற அல்லது கணக்கிலிருந்து வெளியேற கீழே உள்ள பொத்தான்களைப் பயன்படுத்தவும்.`
      : selectedLanguage === 'hi'
        ? `कारीगर प्रोफ़ाइल एवं सेटिंग्स। नाम: ${artisanName}। शिल्प: ${craftType}। क्लस्टर: ${clusterName}। भाषा बदलने या खाते से लॉग आउट करने के लिए नीचे दिए गए विकल्पों का उपयोग करें।`
        : `Artisan Profile and Settings. Maker: ${artisanName}. Craft: ${craftType}. Cluster: ${clusterName}. Use the buttons below to switch language or log out.`;

  const handleSignOut = () => {
    if (isSigningOut) return;
    speechService.triggerHaptic('warning');

    const confirmTitle =
      selectedLanguage === 'ta' ? 'வெளியேறவா?' : selectedLanguage === 'hi' ? 'लॉग आउट करें?' : 'Sign Out?';
    const confirmMessage =
      selectedLanguage === 'ta'
        ? 'உங்கள் கணக்கிலிருந்து வெளியேற விரும்புகிறீர்களா? மீண்டும் உள்நுழைய உள்நுழைவு பக்கத்திற்கு அனுப்பப்படுவீர்கள்.'
        : selectedLanguage === 'hi'
          ? 'क्या आप अपने खाते से लॉग आउट करना चाहते हैं? आपको भाषा चयन व लॉगिन स्क्रीन पर ले जाया जाएगा।'
          : 'Are you sure you want to sign out? You will be redirected to the sign-in screen.';

    const performSignOut = async () => {
      setIsSigningOut(true);
      try {
        await signOut();
      } finally {
        router.replace('/(auth)/language');
      }
    };

    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
      const ok = window.confirm(`${confirmTitle}\n\n${confirmMessage}`);
      if (ok) {
        performSignOut();
      }
    } else {
      Alert.alert(confirmTitle, confirmMessage, [
        {
          text: selectedLanguage === 'ta' ? 'ரத்து' : selectedLanguage === 'hi' ? 'ரद्द करें' : 'Cancel',
          style: 'cancel',
        },
        {
          text: selectedLanguage === 'ta' ? 'வெளியேறு' : selectedLanguage === 'hi' ? 'लॉग आउट' : 'Sign Out',
          style: 'destructive',
          onPress: performSignOut,
        },
      ]);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Top Header */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => safeGoBack(router, '/(artisan)')}
          accessibilityLabel="Go back"
        >
          <Text style={styles.backButtonText}>← {selectedLanguage === 'ta' ? 'பின்செல்' : selectedLanguage === 'hi' ? 'वापस' : 'Back'}</Text>
        </TouchableOpacity>
        <SpeakScreenButton textToSpeak={screenSpeech} variant="header" />
      </View>

      {/* Guest Mode Indicator */}
      {isGuest && (
        <View style={styles.guestBanner}>
          <Text style={styles.guestBannerText}>
            🌟 {selectedLanguage === 'ta' ? 'விருந்தினர் பயன்முறை (பார்வை மட்டும்)' : selectedLanguage === 'hi' ? 'अतिथि मोड (सुरक्षित पूर्वावलोकन)' : 'Guest Demo Mode (Safe Explorer)'}
          </Text>
        </View>
      )}

      {/* Success Banner */}
      {successToast && (
        <View style={styles.successBanner}>
          <Text style={styles.successBannerText}>{successToast}</Text>
        </View>
      )}

      {/* Hero Artisan Profile Card */}
      <View style={styles.profileCard}>
        <View style={styles.avatarWrapper}>
          <UserAvatar
            avatarUrl={profile?.avatar_url}
            name={artisanName}
            role="artisan"
            size={88}
            showEditBadge={true}
            onPress={() => setShowPhotoModal(true)}
            accessibilityLabel="Change profile photo"
          />
          {isUploadingAvatar && (
            <View style={styles.avatarLoadingOverlay}>
              <ActivityIndicator size="small" color="#FFFFFF" />
            </View>
          )}
        </View>

        <TouchableOpacity
          style={styles.changePhotoBtn}
          onPress={() => setShowPhotoModal(true)}
          accessibilityLabel="Change profile photo"
          accessibilityRole="button"
        >
          <Text style={styles.changePhotoBtnText}>
            📷 {selectedLanguage === 'ta' ? 'புகைப்படம் மாற்று' : selectedLanguage === 'hi' ? 'फोटो बदलें' : 'Change Photo'}
          </Text>
        </TouchableOpacity>

        <Text style={styles.artisanName}>{artisanName}</Text>
        {isVerified && (
          <View style={styles.verifiedBadgeRow}>
            <Text style={styles.verifiedBadgeText}>🏅 {selectedLanguage === 'ta' ? 'சான்றளிக்கப்பட்ட கைவினைஞர்' : selectedLanguage === 'hi' ? 'प्रमाणित शिल्पकार' : 'Verified Artisan'}</Text>
          </View>
        )}
        <Text style={styles.clusterText}>📍 {clusterName}</Text>
        <View style={styles.ratingRow}>
          <Text style={styles.ratingText}>⭐ {ratingAvg} / 5.0</Text>
          <Text style={styles.ratingSub}>({ratingCount} {selectedLanguage === 'ta' ? 'மதிப்புரைகள்' : selectedLanguage === 'hi' ? 'समीक्षाएं' : 'reviews'})</Text>
        </View>
      </View>

      {/* Maker Details Card with Dynamic Editing */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.cardHeading}>
            📋 {selectedLanguage === 'ta' ? 'கைவினைஞர் விவரங்கள்' : selectedLanguage === 'hi' ? 'कारीगर विवरण' : 'Maker Credentials & Details'}
          </Text>
          <TouchableOpacity
            style={styles.editToggleBtn}
            onPress={() => (isEditing ? setIsEditing(false) : handleStartEdit())}
            accessibilityLabel="Toggle edit profile"
          >
            <Text style={styles.editToggleBtnText}>
              {isEditing
                ? (selectedLanguage === 'ta' ? 'ரத்து' : selectedLanguage === 'hi' ? 'रद्द करें' : 'Cancel')
                : (selectedLanguage === 'ta' ? '✏️ திருத்து' : selectedLanguage === 'hi' ? '✏️ संपादित करें' : '✏️ Edit Profile')}
            </Text>
          </TouchableOpacity>
        </View>

        {isEditing ? (
          <View style={styles.editForm}>
            {/* Full Name */}
            <View style={styles.editFormGroup}>
              <Text style={styles.editLabel}>{selectedLanguage === 'ta' ? 'முழு பெயர் *' : selectedLanguage === 'hi' ? 'पूरा नाम *' : 'Full Name *'}</Text>
              <TextInput
                style={styles.editInput}
                value={editName}
                onChangeText={setEditName}
                placeholder="Enter full name"
                placeholderTextColor={COLORS.textMuted}
              />
            </View>

            {/* Craft Specialization */}
            <View style={styles.editFormGroup}>
              <Text style={styles.editLabel}>{selectedLanguage === 'ta' ? 'கைவினை வகை' : selectedLanguage === 'hi' ? 'शिल्प विधा' : 'Primary Craft Type'}</Text>
              <TextInput
                style={styles.editInput}
                value={editCraftType}
                onChangeText={setEditCraftType}
                placeholder="e.g. Pottery, Handloom, Woodcraft"
                placeholderTextColor={COLORS.textMuted}
              />
            </View>

            {/* Artisan Cluster / Region */}
            <View style={styles.editFormGroup}>
              <Text style={styles.editLabel}>{selectedLanguage === 'ta' ? 'கிளஸ்டர் / பிராந்தியம்' : selectedLanguage === 'hi' ? 'शिल्प क्लस्टर / क्षेत्र' : 'Artisan Cluster / Region'}</Text>
              <TextInput
                style={styles.editInput}
                value={editCluster}
                onChangeText={setEditCluster}
                placeholder="e.g. Gorakhpur GI Cluster, Kanchipuram"
                placeholderTextColor={COLORS.textMuted}
              />
            </View>

            {/* State & District Row */}
            <View style={styles.editFormRow}>
              <View style={[styles.editFormGroup, { flex: 1, marginRight: 8 }]}>
                <Text style={styles.editLabel}>{selectedLanguage === 'ta' ? 'மாநிலம்' : selectedLanguage === 'hi' ? 'राज्य' : 'State'}</Text>
                <TextInput
                  style={styles.editInput}
                  value={editState}
                  onChangeText={setEditState}
                  placeholder="State"
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>
              <View style={[styles.editFormGroup, { flex: 1 }]}>
                <Text style={styles.editLabel}>{selectedLanguage === 'ta' ? 'மாவட்டம்' : selectedLanguage === 'hi' ? 'जिला' : 'District'}</Text>
                <TextInput
                  style={styles.editInput}
                  value={editDistrict}
                  onChangeText={setEditDistrict}
                  placeholder="District"
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>
            </View>

            {/* Pincode & Experience Row */}
            <View style={styles.editFormRow}>
              <View style={[styles.editFormGroup, { flex: 1, marginRight: 8 }]}>
                <Text style={styles.editLabel}>{selectedLanguage === 'ta' ? 'அஞ்சல் குறியீடு' : selectedLanguage === 'hi' ? 'पिनकोड' : 'Pincode'}</Text>
                <TextInput
                  style={styles.editInput}
                  value={editPincode}
                  onChangeText={setEditPincode}
                  placeholder="e.g. 600001"
                  keyboardType="numeric"
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>
              <View style={[styles.editFormGroup, { flex: 1 }]}>
                <Text style={styles.editLabel}>{selectedLanguage === 'ta' ? 'அனுபவம் (ஆண்டுகள்)' : selectedLanguage === 'hi' ? 'अनुभव (वर्ष)' : 'Years Exp'}</Text>
                <TextInput
                  style={styles.editInput}
                  value={editYearsExp}
                  onChangeText={setEditYearsExp}
                  placeholder="15"
                  keyboardType="numeric"
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>
            </View>

            {/* Phone */}
            <View style={styles.editFormGroup}>
              <Text style={styles.editLabel}>{selectedLanguage === 'ta' ? 'தொலைபேசி எண்' : selectedLanguage === 'hi' ? 'फ़ोन नंबर' : 'Phone Number'}</Text>
              <TextInput
                style={styles.editInput}
                value={editPhone}
                onChangeText={setEditPhone}
                placeholder="+91..."
                keyboardType="phone-pad"
                placeholderTextColor={COLORS.textMuted}
              />
            </View>

            {/* Bio / Artisan Story */}
            <View style={styles.editFormGroup}>
              <Text style={styles.editLabel}>{selectedLanguage === 'ta' ? 'சுயவிவரம் / கைவினை வரலாறு' : selectedLanguage === 'hi' ? 'कारीगर कहानी' : 'Artisan Story / Bio'}</Text>
              <TextInput
                style={[styles.editInput, { minHeight: 60 }]}
                value={editBio}
                onChangeText={setEditBio}
                placeholder="Share your heritage craft story..."
                multiline
                placeholderTextColor={COLORS.textMuted}
              />
            </View>

            {/* Save Button */}
            <TouchableOpacity
              style={styles.saveProfileBtn}
              onPress={handleSaveProfile}
              disabled={isSaving}
            >
              {isSaving ? (
                <ActivityIndicator size="small" color={COLORS.textInverse} />
              ) : (
                <Text style={styles.saveProfileBtnText}>
                  💾 {selectedLanguage === 'ta' ? 'மாற்றங்களை சேமி' : selectedLanguage === 'hi' ? 'परिवर्तन सहेजें' : 'Save Profile Changes'}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        ) : (
          <View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{selectedLanguage === 'ta' ? 'கைவினை வகை:' : selectedLanguage === 'hi' ? 'शिल्प विधा:' : 'Craft Specialization:'}</Text>
              <Text style={styles.detailValue}>{craftType}</Text>
            </View>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{selectedLanguage === 'ta' ? 'கிளஸ்டர் / பகுதி:' : selectedLanguage === 'hi' ? 'क्लस्टर क्षेत्र:' : 'Craft Cluster:'}</Text>
              <Text style={styles.detailValue}>{clusterName}</Text>
            </View>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{selectedLanguage === 'ta' ? 'இருப்பிடம்:' : selectedLanguage === 'hi' ? 'स्थान:' : 'Location:'}</Text>
              <Text style={styles.detailValue}>{districtDisplay !== 'Not specified' ? `${districtDisplay}, ${stateDisplay}` : stateDisplay}</Text>
            </View>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{selectedLanguage === 'ta' ? 'அஞ்சல் குறியீடு:' : selectedLanguage === 'hi' ? 'पिनकोड:' : 'Pincode:'}</Text>
              <Text style={styles.detailValue}>{pincodeDisplay}</Text>
            </View>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{selectedLanguage === 'ta' ? 'அனுபவம்:' : selectedLanguage === 'hi' ? 'अनुभव:' : 'Experience:'}</Text>
              <Text style={styles.detailValue}>{experienceDisplay}</Text>
            </View>

            {bioDisplay ? (
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>{selectedLanguage === 'ta' ? 'கைவினைஞர் கதை:' : selectedLanguage === 'hi' ? 'कारीगर कहानी:' : 'Artisan Story:'}</Text>
                <Text style={styles.detailValue}>{bioDisplay}</Text>
              </View>
            ) : null}

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{selectedLanguage === 'ta' ? 'மின்னஞ்சல்:' : selectedLanguage === 'hi' ? 'ईमेल:' : 'Email Account:'}</Text>
              <Text style={styles.detailValue}>{emailDisplay}</Text>
            </View>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{selectedLanguage === 'ta' ? 'தொலைபேசி:' : selectedLanguage === 'hi' ? 'फ़ोन:' : 'Contact Phone:'}</Text>
              <Text style={styles.detailValue}>{phoneDisplay}</Text>
            </View>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{selectedLanguage === 'ta' ? 'கணக்கு நிலை:' : selectedLanguage === 'hi' ? 'स्थिति:' : 'Account Status:'}</Text>
              <Text style={[styles.detailValue, { color: COLORS.deepGreen, fontWeight: '800' }]}>
                ✓ {isVerified ? (selectedLanguage === 'ta' ? 'சரிபார்க்கப்பட்டது (சான்றளிக்கப்பட்ட மாஸ்டர்)' : selectedLanguage === 'hi' ? 'सत्यापित (प्रमाणित कारीगर)' : 'Verified Artisan Profile') : 'Active Member'}
              </Text>
            </View>
          </View>
        )}
      </View>

      {/* Language Switcher Card */}
      <View style={styles.card}>
        <Text style={styles.cardHeading}>
          🌐 {selectedLanguage === 'ta' ? 'பயன்பாட்டு மொழி தேர்வு' : selectedLanguage === 'hi' ? 'भाषा बदलें' : 'Preferred Language'}
        </Text>
        <Text style={styles.cardSub}>
          {selectedLanguage === 'ta'
            ? 'உங்கள் விருப்ப மொழியைத் தேர்வு செய்யுங்கள். குரல் அறிவிப்புகள் மற்றும் உரை தானாக மாறும்.'
            : selectedLanguage === 'hi'
              ? 'अपनी पसंदीदा भाषा चुनें। सभी स्क्रीन और वॉइस नेविगेशन इसी भाषा में काम करेंगे।'
              : 'Select your native dialect. Screen text and voice guidance will update instantly.'}
        </Text>

        <View style={styles.langGrid}>
          {SUPPORTED_LANGUAGES.map((lang) => {
            const isSelected = selectedLanguage === lang.code;
            return (
              <TouchableOpacity
                key={lang.code}
                style={[styles.langChip, isSelected && styles.langChipActive]}
                onPress={async () => {
                  speechService.triggerHaptic('light');
                  await setLanguage(lang.code);
                  await speechService.speak(lang.spokenPrompt, lang.code);
                }}
                accessibilityLabel={`Select ${lang.englishName}`}
              >
                <Text style={[styles.langChipText, isSelected && styles.langChipTextActive]}>
                  {lang.name}
                </Text>
                {isSelected && <Text style={styles.checkmark}> ✓</Text>}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Quick Navigation Shortcuts */}
      <View style={styles.card}>
        <Text style={styles.cardHeading}>
          ⚡ {selectedLanguage === 'ta' ? 'விரைவு செயல்கள்' : selectedLanguage === 'hi' ? 'त्वरित लिंक' : 'Quick Actions'}
        </Text>

        <TouchableOpacity
          style={styles.actionRowBtn}
          onPress={() => router.push('/(artisan)/products')}
        >
          <Text style={styles.actionBtnIcon}>🏺</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.actionBtnTitle}>
              {selectedLanguage === 'ta' ? 'என் தயாரிப்புகள் மேலாண்மை' : selectedLanguage === 'hi' ? 'मेरे शिल्प प्रबंधित करें' : 'Manage My Products'}
            </Text>
            <Text style={styles.actionBtnSub}>
              {selectedLanguage === 'ta' ? 'இருப்பு, படங்கள் மற்றும் விலைகளை சரிசெய்ய' : selectedLanguage === 'hi' ? 'स्टॉक, फोटो और कीमतें देखें' : 'View stock, uploaded images, and wholesale prices'}
            </Text>
          </View>
          <Text style={styles.actionArrow}>→</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionRowBtn}
          onPress={() => router.push('/(buyer)')}
        >
          <Text style={styles.actionBtnIcon}>🛍️</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.actionBtnTitle}>
              {selectedLanguage === 'ta' ? 'வாங்குபவர் சந்தைக் காட்சியைப் பார்வையிட' : selectedLanguage === 'hi' ? 'खरीदार बाज़ार दृश्य देखें' : 'Preview Buyer Marketplace'}
            </Text>
            <Text style={styles.actionBtnSub}>
              {selectedLanguage === 'ta' ? 'வாங்குபவர்கள் உங்கள் கைவினைகளை எவ்வாறு பார்க்கிறார்கள் என்பதைக் காண' : selectedLanguage === 'hi' ? 'देखें खरीदार आपके शिल्प कैसे देखते हैं' : 'See how buyers discover your GI certified crafts'}
            </Text>
          </View>
          <Text style={styles.actionArrow}>→</Text>
        </TouchableOpacity>
      </View>

      {/* Log Out Button */}
      <View style={styles.signOutBox}>
        <Text style={styles.signOutHint}>
          {selectedLanguage === 'ta'
            ? 'வேறு கணக்கில் உள்நுழைய அல்லது மொழித் திரைக்குத் திரும்ப வெளியேறவும்.'
            : selectedLanguage === 'hi'
              ? 'दूसरे खाते में लॉगिन करने के लिए लॉग आउट करें।'
              : 'Sign out to switch to another artisan account or return to the language selection screen.'}
        </Text>

        <TouchableOpacity
          style={styles.signOutBtn}
          onPress={handleSignOut}
          disabled={isSigningOut}
          accessibilityLabel="Sign out of artisan account"
        >
          <Text style={styles.signOutBtnText}>
            🚪 {isSigningOut
              ? (selectedLanguage === 'ta' ? 'வெளியேறுகிறது...' : selectedLanguage === 'hi' ? 'लॉग आउट हो रहा है...' : 'Signing out...')
              : (selectedLanguage === 'ta' ? 'கணக்கிலிருந்து வெளியேறு' : selectedLanguage === 'hi' ? 'खाते से लॉग आउट करें' : 'Sign Out of Account')}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Photo Picker Modal */}
      <Modal
        visible={showPhotoModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowPhotoModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowPhotoModal(false)}
        >
          <View style={styles.modalContainer}>
            <Text style={styles.modalTitle}>
              {selectedLanguage === 'ta' ? 'சுயவிவர புகைப்படம்' : selectedLanguage === 'hi' ? 'प्रोफ़ाइल फ़ोटो' : 'Profile Photo'}
            </Text>
            <Text style={styles.modalSubtitle}>
              {selectedLanguage === 'ta'
                ? 'உங்கள் தொழில்முறை புகைப்படத்தைப் பதிவேற்றவும்'
                : selectedLanguage === 'hi'
                  ? 'अपनी पेशेवर प्रोफ़ाइल फ़ोटो अपलोड करें'
                  : 'Choose an option to update your photo'}
            </Text>

            <TouchableOpacity style={styles.modalBtn} onPress={handleTakePhoto}>
              <Text style={styles.modalBtnIcon}>📸</Text>
              <Text style={styles.modalBtnText}>
                {selectedLanguage === 'ta' ? 'புகைப்படம் எடுக்கவும்' : selectedLanguage === 'hi' ? 'कैमरा से फोटो लें' : 'Take Photo'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.modalBtn} onPress={handlePickFromGallery}>
              <Text style={styles.modalBtnIcon}>🖼️</Text>
              <Text style={styles.modalBtnText}>
                {selectedLanguage === 'ta' ? 'கேலரியில் இருந்து தேர்வு செய்யவும்' : selectedLanguage === 'hi' ? 'गैलरी से चुनें' : 'Choose from Gallery'}
              </Text>
            </TouchableOpacity>

            {profile?.avatar_url ? (
              <TouchableOpacity style={[styles.modalBtn, styles.modalBtnDanger]} onPress={handleRemovePhoto}>
                <Text style={styles.modalBtnIcon}>🗑️</Text>
                <Text style={[styles.modalBtnText, styles.modalBtnTextDanger]}>
                  {selectedLanguage === 'ta' ? 'புகைப்படத்தை அகற்று' : selectedLanguage === 'hi' ? 'फोटो हटाएं' : 'Remove Photo (Revert to Default)'}
                </Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              style={styles.modalCancelBtn}
              onPress={() => setShowPhotoModal(false)}
            >
              <Text style={styles.modalCancelBtnText}>
                {selectedLanguage === 'ta' ? 'ரத்து' : selectedLanguage === 'hi' ? 'ரद्द करें' : 'Cancel'}
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Photo Preview & Confirm Modal */}
      <Modal
        visible={!!previewPhotoUri}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setPreviewPhotoUri(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.previewContainer}>
            <Text style={styles.modalTitle}>
              {selectedLanguage === 'ta' ? 'முன்னோட்டம்' : selectedLanguage === 'hi' ? 'पूर्वावलोकन' : 'Preview Photo'}
            </Text>
            {previewPhotoUri && (
              <View style={styles.previewAvatarBox}>
                <UserAvatar
                  avatarUrl={previewPhotoUri}
                  name={artisanName}
                  role="artisan"
                  size={120}
                />
              </View>
            )}
            <View style={styles.previewActions}>
              <TouchableOpacity
                style={styles.previewCancelBtn}
                onPress={() => setPreviewPhotoUri(null)}
                disabled={isUploadingAvatar}
              >
                <Text style={styles.previewCancelText}>
                  {selectedLanguage === 'ta' ? 'ரத்து' : selectedLanguage === 'hi' ? 'रद्द करें' : 'Cancel'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.previewConfirmBtn}
                onPress={handleConfirmUpload}
                disabled={isUploadingAvatar}
              >
                {isUploadingAvatar ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.previewConfirmText}>
                    {selectedLanguage === 'ta' ? 'சேமிக்கவும் ✓' : selectedLanguage === 'hi' ? 'सहेजें ✓' : 'Save Photo ✓'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    padding: SPACING.md,
    paddingBottom: SPACING.xxl,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  backButton: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.creamMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  backButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  guestBanner: {
    backgroundColor: '#FFF8E1',
    borderWidth: 1,
    borderColor: '#FFE082',
    borderRadius: RADIUS.md,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: SPACING.md,
    alignItems: 'center',
  },
  guestBannerText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#8D6E63',
  },
  profileCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.md,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  avatarCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.creamSurface,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.terracotta,
    marginBottom: SPACING.sm,
  },
  avatarEmoji: {
    fontSize: 36,
  },
  artisanName: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.primaryDark,
    marginBottom: 4,
  },
  verifiedBadgeRow: {
    backgroundColor: '#E8F5E9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    marginBottom: 6,
  },
  verifiedBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.deepGreen,
  },
  clusterText: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginBottom: 6,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ratingText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.terracotta,
  },
  ratingSub: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  cardHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.primaryDark,
    marginBottom: SPACING.sm,
  },
  cardSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginBottom: SPACING.md,
    lineHeight: 18,
  },
  detailRow: {
    marginBottom: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: '#F5ECE1',
    paddingBottom: 6,
  },
  detailLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '600',
    marginBottom: 2,
  },
  detailValue: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  langGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  langChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.creamMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
  },
  langChipActive: {
    backgroundColor: COLORS.terracotta,
    borderColor: COLORS.terracotta,
  },
  langChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  langChipTextActive: {
    color: '#FFF',
  },
  checkmark: {
    color: '#FFF',
    fontWeight: '800',
  },
  actionRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F5ECE1',
    gap: 12,
  },
  actionBtnIcon: {
    fontSize: 24,
  },
  actionBtnTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  actionBtnSub: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  actionArrow: {
    fontSize: 16,
    color: COLORS.textMuted,
    fontWeight: '800',
  },
  signOutBox: {
    marginTop: SPACING.sm,
    padding: SPACING.md,
    backgroundColor: '#FFF5F5',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: '#FFD6D6',
    alignItems: 'center',
  },
  signOutHint: {
    fontSize: 12,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginBottom: SPACING.md,
    lineHeight: 17,
  },
  signOutBtn: {
    width: '100%',
    backgroundColor: '#D9534F',
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
  signOutBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '800',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  editToggleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.creamMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  editToggleBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.terracotta,
  },
  editForm: {
    marginTop: SPACING.xs,
  },
  editFormGroup: {
    marginBottom: SPACING.sm,
  },
  editFormRow: {
    flexDirection: 'row',
  },
  editLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginBottom: 4,
  },
  editInput: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  saveProfileBtn: {
    backgroundColor: COLORS.terracotta,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.xs,
  },
  saveProfileBtnText: {
    color: COLORS.textInverse,
    fontWeight: '800',
    fontSize: 13,
  },
  successBanner: {
    backgroundColor: '#E8F5E9',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: '#C8E6C9',
    marginBottom: SPACING.sm,
  },
  successBannerText: {
    color: COLORS.deepGreen,
    fontWeight: '700',
    fontSize: 13,
    textAlign: 'center',
  },
  avatarWrapper: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs,
  },
  avatarLoadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 44,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  changePhotoBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    backgroundColor: COLORS.creamMuted,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.terracotta,
    marginBottom: SPACING.sm,
  },
  changePhotoBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.terracottaDark,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  modalContainer: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 6,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.primaryDark,
    marginBottom: 4,
  },
  modalSubtitle: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginBottom: SPACING.md,
  },
  modalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    paddingVertical: 12,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.creamMuted,
    marginBottom: SPACING.xs,
    gap: 12,
  },
  modalBtnDanger: {
    backgroundColor: '#FEE2E2',
  },
  modalBtnIcon: {
    fontSize: 18,
  },
  modalBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  modalBtnTextDanger: {
    color: '#DC2626',
  },
  modalCancelBtn: {
    marginTop: SPACING.xs,
    paddingVertical: 10,
    width: '100%',
    alignItems: 'center',
  },
  modalCancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  previewContainer: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    alignItems: 'center',
  },
  previewAvatarBox: {
    marginVertical: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewActions: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    marginTop: SPACING.sm,
  },
  previewCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.creamMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewCancelText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  previewConfirmBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewConfirmText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
