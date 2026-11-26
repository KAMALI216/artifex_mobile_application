import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  TextInput,
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
} from 'react-native';
import { router } from 'expo-router';
import { COLORS } from '@/theme/colors';
import { SPACING, RADIUS } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { speechService } from '@/services/speech';
import { SpeakScreenButton } from '@/components/SpeakScreenButton';
import { Button } from '@/components/Button';
import { UserAvatar } from '@/components/UserAvatar';
import { avatarService } from '@/services/avatarService';
import { SUPPORTED_LANGUAGES } from '@/i18n';

export default function BuyerProfileScreen() {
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

  const buyerName = profile?.full_name || (user?.user_metadata as any)?.full_name || (isGuest ? 'Demo Buyer' : 'Buyer');
  const businessName = profile?.business_name || (isGuest ? 'Heritage Craft Curators (Demo)' : 'Not specified');
  const buyerType = profile?.buyer_type || (isGuest ? 'Wholesaler' : 'Individual');
  const emailDisplay = profile?.email || user?.email || (isGuest ? 'buyer.demo@artifex.guest' : 'Not provided');
  const phoneDisplay = profile?.phone || user?.phone || (isGuest ? '+91 00000 00000' : 'Not provided');
  const cityDisplay = profile?.city || 'Not specified';
  const stateDisplay = profile?.state || 'Not specified';
  const districtDisplay = profile?.district || 'Not specified';
  const pincodeDisplay = profile?.pincode || 'Not specified';
  const gstDisplay = profile?.gst_number || (isGuest ? 'DEMO-GST-0000' : 'Not registered');

  // Form states for profile editing
  const [editName, setEditName] = useState(profile?.full_name || '');
  const [editBusiness, setEditBusiness] = useState(profile?.business_name || '');
  const [editCity, setEditCity] = useState(profile?.city || '');
  const [editState, setEditState] = useState(profile?.state || '');
  const [editDistrict, setEditDistrict] = useState(profile?.district || '');
  const [editPincode, setEditPincode] = useState(profile?.pincode || '');
  const [editPhone, setEditPhone] = useState(profile?.phone || '');
  const [editGst, setEditGst] = useState(profile?.gst_number || '');
  const [editBuyerType, setEditBuyerType] = useState(profile?.buyer_type || 'wholesaler');

  useEffect(() => {
    if (profile) {
      setEditName(profile.full_name || '');
      setEditBusiness(profile.business_name || '');
      setEditCity(profile.city || '');
      setEditState(profile.state || '');
      setEditDistrict(profile.district || '');
      setEditPincode(profile.pincode || '');
      setEditPhone(profile.phone || '');
      setEditGst(profile.gst_number || '');
      setEditBuyerType(profile.buyer_type || 'wholesaler');
    }
  }, [profile]);

  const handleStartEdit = () => {
    speechService.triggerHaptic('light');
    if (profile) {
      setEditName(profile.full_name || '');
      setEditBusiness(profile.business_name || '');
      setEditCity(profile.city || '');
      setEditState(profile.state || '');
      setEditDistrict(profile.district || '');
      setEditPincode(profile.pincode || '');
      setEditPhone(profile.phone || '');
      setEditGst(profile.gst_number || '');
      setEditBuyerType(profile.buyer_type || 'wholesaler');
    }
    setIsEditing(true);
  };

  const handleSaveProfile = async () => {
    speechService.triggerHaptic('medium');
    setIsSaving(true);

    const res = await updateProfile({
      full_name: editName.trim() || buyerName,
      business_name: editBusiness.trim() || undefined,
      city: editCity.trim() || undefined,
      state: editState.trim() || undefined,
      district: editDistrict.trim() || undefined,
      pincode: editPincode.trim() || undefined,
      phone: editPhone.trim() || undefined,
      gst_number: editGst.trim() || undefined,
      buyer_type: editBuyerType as any,
    });

    setIsSaving(false);

    if (res.success) {
      speechService.triggerHaptic('success');
      setIsEditing(false);
      setSuccessToast(
        selectedLanguage === 'ta'
          ? 'சுயவிவரம் வெற்றிகரமாக சேமிக்கப்பட்டது!'
          : selectedLanguage === 'hi'
            ? 'आपकी प्रोफ़ाइल सफलतापूर्वक अपडेट हो गई!'
            : 'Buyer profile successfully updated!'
      );
      setTimeout(() => setSuccessToast(null), 4000);
    } else {
      speechService.triggerHaptic('warning');
      Alert.alert(
        selectedLanguage === 'ta' ? 'பிழை' : selectedLanguage === 'hi' ? 'त्रुटि' : 'Error',
        res.error || 'Failed to update profile in database.'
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
    const activeUserId = user?.id || profile?.id || 'guest-buyer';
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
            : 'Buyer profile photo successfully updated!'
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
    const activeUserId = user?.id || profile?.id || 'guest-buyer';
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
      ? `வாங்குபவர் கணக்கு மற்றும் அமைப்புகள். பெயர்: ${buyerName}. வணிகம்: ${businessName}.`
      : selectedLanguage === 'hi'
        ? `खरीदार प्रोफ़ाइल एवं सेटिंग्स। नाम: ${buyerName}। व्यवसाय: ${businessName}।`
        : `Buyer profile and settings. Name: ${buyerName}. Business: ${businessName}.`;

  const handleSignOut = () => {
    if (isSigningOut) return;
    speechService.triggerHaptic('warning');

    const confirmTitle =
      selectedLanguage === 'ta' ? 'வெளியேறவா?' : selectedLanguage === 'hi' ? 'लॉग आउट करें?' : 'Sign Out?';
    const confirmMessage =
      selectedLanguage === 'ta'
        ? 'உங்கள் வாங்குபவர் கணக்கிலிருந்து வெளியேற விரும்புகிறீர்களா?'
        : selectedLanguage === 'hi'
          ? 'क्या आप अपने खरीदार खाते से लॉग आउट करना चाहते हैं?'
          : 'Are you sure you want to sign out from your buyer account?';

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
          text: selectedLanguage === 'ta' ? 'ரத்து' : selectedLanguage === 'hi' ? 'रद्द करें' : 'Cancel',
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
      <View style={styles.topBar}>
        <Text style={styles.badge}>
          {selectedLanguage === 'ta'
            ? '🏢 வாங்குபவர் சுயவிவரம்'
            : selectedLanguage === 'hi'
              ? '🏢 खरीदार प्रोफ़ाइल'
              : '🏢 Buyer Profile'}
        </Text>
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

      {/* Success Notification */}
      {successToast && (
        <View style={styles.successBanner}>
          <Text style={styles.successBannerText}>{successToast}</Text>
        </View>
      )}

      {/* Profile Card */}
      <View style={styles.profileCard}>
        <View style={styles.avatarWrapper}>
          <UserAvatar
            avatarUrl={profile?.avatar_url}
            name={buyerName}
            role="buyer"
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

        <Text style={styles.name}>{buyerName}</Text>
        <Text style={styles.subtext}>{businessName}</Text>
        <View style={styles.volumeBand}>
          <Text style={styles.volumeText}>
            {selectedLanguage === 'ta'
              ? `வணிக வகை: ${buyerType}`
              : selectedLanguage === 'hi'
                ? `प्रकार: ${buyerType}`
                : `Type: ${buyerType.toUpperCase()}`}
          </Text>
        </View>
      </View>

      {/* Business Details Card with Dynamic Editing */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.cardTitle}>
            📋 {selectedLanguage === 'ta' ? 'வணிக விவரங்கள்' : selectedLanguage === 'hi' ? 'व्यावसायिक विवरण' : 'Business Credentials'}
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
                placeholder="Buyer Name"
                placeholderTextColor={COLORS.textMuted}
              />
            </View>

            {/* Business / Company Name */}
            <View style={styles.editFormGroup}>
              <Text style={styles.editLabel}>{selectedLanguage === 'ta' ? 'நிறுவன பெயர்' : selectedLanguage === 'hi' ? 'कंपनी का नाम' : 'Business / Organization Name'}</Text>
              <TextInput
                style={styles.editInput}
                value={editBusiness}
                onChangeText={setEditBusiness}
                placeholder="Company Name"
                placeholderTextColor={COLORS.textMuted}
              />
            </View>

            {/* City & State Row */}
            <View style={styles.editFormRow}>
              <View style={[styles.editFormGroup, { flex: 1, marginRight: 8 }]}>
                <Text style={styles.editLabel}>{selectedLanguage === 'ta' ? 'நகரம்' : selectedLanguage === 'hi' ? 'शहर' : 'City'}</Text>
                <TextInput
                  style={styles.editInput}
                  value={editCity}
                  onChangeText={setEditCity}
                  placeholder="City"
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>
              <View style={[styles.editFormGroup, { flex: 1 }]}>
                <Text style={styles.editLabel}>{selectedLanguage === 'ta' ? 'மாநிலம்' : selectedLanguage === 'hi' ? 'राज्य' : 'State'}</Text>
                <TextInput
                  style={styles.editInput}
                  value={editState}
                  onChangeText={setEditState}
                  placeholder="State"
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>
            </View>

            {/* District & Pincode Row */}
            <View style={styles.editFormRow}>
              <View style={[styles.editFormGroup, { flex: 1, marginRight: 8 }]}>
                <Text style={styles.editLabel}>{selectedLanguage === 'ta' ? 'மாவட்டம்' : selectedLanguage === 'hi' ? 'जिला' : 'District'}</Text>
                <TextInput
                  style={styles.editInput}
                  value={editDistrict}
                  onChangeText={setEditDistrict}
                  placeholder="District"
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>
              <View style={[styles.editFormGroup, { flex: 1 }]}>
                <Text style={styles.editLabel}>{selectedLanguage === 'ta' ? 'அஞ்சல் குறியீடு' : selectedLanguage === 'hi' ? 'पिनकोड' : 'Pincode'}</Text>
                <TextInput
                  style={styles.editInput}
                  value={editPincode}
                  onChangeText={setEditPincode}
                  placeholder="e.g. 400001"
                  keyboardType="numeric"
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>
            </View>

            {/* Phone & GST Row */}
            <View style={styles.editFormRow}>
              <View style={[styles.editFormGroup, { flex: 1, marginRight: 8 }]}>
                <Text style={styles.editLabel}>{selectedLanguage === 'ta' ? 'தொலைபேசி' : selectedLanguage === 'hi' ? 'फ़ोन नंबर' : 'Phone'}</Text>
                <TextInput
                  style={styles.editInput}
                  value={editPhone}
                  onChangeText={setEditPhone}
                  placeholder="+91..."
                  keyboardType="phone-pad"
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>
              <View style={[styles.editFormGroup, { flex: 1 }]}>
                <Text style={styles.editLabel}>GSTIN</Text>
                <TextInput
                  style={styles.editInput}
                  value={editGst}
                  onChangeText={setEditGst}
                  placeholder="27AAAAA0000A1Z5"
                  autoCapitalize="characters"
                  placeholderTextColor={COLORS.textMuted}
                />
              </View>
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
              <Text style={styles.detailLabel}>{selectedLanguage === 'ta' ? 'நிறுவனம்:' : selectedLanguage === 'hi' ? 'कंपनी / व्यवसाय:' : 'Business Name:'}</Text>
              <Text style={styles.detailValue}>{businessName}</Text>
            </View>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{selectedLanguage === 'ta' ? 'நகரம் / இடம்:' : selectedLanguage === 'hi' ? 'शहर / स्थान:' : 'City / Location:'}</Text>
              <Text style={styles.detailValue}>{cityDisplay !== 'Not specified' ? `${cityDisplay}${stateDisplay !== 'Not specified' ? `, ${stateDisplay}` : ''}` : stateDisplay}</Text>
            </View>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{selectedLanguage === 'ta' ? 'அஞ்சல் குறியீடு:' : selectedLanguage === 'hi' ? 'पिनकोड:' : 'Pincode:'}</Text>
              <Text style={styles.detailValue}>{pincodeDisplay}</Text>
            </View>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>GSTIN:</Text>
              <Text style={styles.detailValue}>{gstDisplay}</Text>
            </View>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{selectedLanguage === 'ta' ? 'மின்னஞ்சல்:' : selectedLanguage === 'hi' ? 'ईमेल:' : 'Email Address:'}</Text>
              <Text style={styles.detailValue}>{emailDisplay}</Text>
            </View>

            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{selectedLanguage === 'ta' ? 'தொலைபேசி:' : selectedLanguage === 'hi' ? 'फ़ोन:' : 'Contact Phone:'}</Text>
              <Text style={styles.detailValue}>{phoneDisplay}</Text>
            </View>
          </View>
        )}
      </View>

      {/* Language Switcher */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          {selectedLanguage === 'ta' ? 'மொழியை மாற்றவும்' : selectedLanguage === 'hi' ? 'भाषा बदलें' : 'Select Language'}
        </Text>
        <View style={styles.langGrid}>
          {SUPPORTED_LANGUAGES.map((lang) => {
            const isSelected = selectedLanguage === lang.code;
            return (
              <TouchableOpacity
                key={lang.code}
                style={[styles.langChip, isSelected && styles.langChipActive]}
                onPress={() => {
                  speechService.triggerHaptic('light');
                  setLanguage(lang.code);
                }}
                accessibilityLabel={`Switch language to ${lang.englishName}`}
              >
                <Text style={[styles.langChipText, isSelected && styles.langChipTextActive]}>
                  {lang.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Privacy & Settings */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          {selectedLanguage === 'ta' ? 'தனியுரிமை & பாதுகாப்பு' : selectedLanguage === 'hi' ? 'गोपनीयता और डेटा सुरक्षा' : 'Privacy & Security'}
        </Text>
        <View style={styles.switchRow}>
          <View style={styles.switchCol}>
            <Text style={styles.switchTitle}>
              {selectedLanguage === 'ta' ? 'பயன்பாட்டு பகுப்பாய்வு பகிரவும்' : selectedLanguage === 'hi' ? 'विश्लेषिकी डेटा साझा करें' : 'Share Usage Analytics'}
            </Text>
            <Text style={styles.switchDesc}>
              {selectedLanguage === 'ta' ? 'செயலி மேம்பாட்டு பகுப்பாய்வு' : selectedLanguage === 'hi' ? 'निदान विश्लेषण' : 'Anonymous performance analytics'}
            </Text>
          </View>
          <Switch
            value={!profile?.analytics_opt_out}
            onValueChange={async (val) => {
              speechService.triggerHaptic('light');
              await updateProfile({ analytics_opt_out: !val });
            }}
            trackColor={{ false: COLORS.border, true: COLORS.deepGreen }}
          />
        </View>
      </View>

      {/* Sign Out Button */}
      <View style={styles.footer}>
        <Button
          title={
            selectedLanguage === 'ta'
              ? 'வெளியேறு 🚪'
              : selectedLanguage === 'hi'
                ? 'लॉगआउट करें 🚪'
                : 'Sign Out 🚪'
          }
          variant="outline"
          size="large"
          onPress={handleSignOut}
          disabled={isSigningOut}
          loading={isSigningOut}
          accessibilityLabel="Sign out from account"
        />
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
                  ? 'अपनी व्यावसायिक प्रोफ़ाइल फ़ोटो अपलोड करें'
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
                {selectedLanguage === 'ta' ? 'ரத்து' : selectedLanguage === 'hi' ? 'रद्द करें' : 'Cancel'}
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
                  name={buyerName}
                  role="buyer"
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
  badge: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.deepGreen,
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
  profileCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  avatarCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.greenSurface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
  },
  avatarEmoji: {
    fontSize: 36,
  },
  name: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  subtext: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  volumeBand: {
    backgroundColor: COLORS.creamMuted,
    paddingHorizontal: SPACING.md,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    marginTop: SPACING.sm,
  },
  volumeText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.deepGreen,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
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
    backgroundColor: COLORS.deepGreen,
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
    gap: SPACING.xs,
  },
  langChip: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.creamSurface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  langChipActive: {
    backgroundColor: COLORS.deepGreen,
    borderColor: COLORS.deepGreenDark,
  },
  langChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  langChipTextActive: {
    color: COLORS.textInverse,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  switchCol: {
    flex: 1,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  switchDesc: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  footer: {
    marginTop: SPACING.md,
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
    borderColor: COLORS.deepGreen,
    marginBottom: SPACING.sm,
  },
  changePhotoBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.deepGreen,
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
    backgroundColor: COLORS.deepGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewConfirmText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
