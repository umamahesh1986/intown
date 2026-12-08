
import { BRAND_LOGO } from '../utils/branding';
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Image,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Video, ResizeMode } from 'expo-av';
import { sendOtpApi } from '../utils/api';

const CARD_WIDTH = 520;
const RADIUS = 12;
const VIDEO_URL =
  'https://intown-dev.s3.ap-south-1.amazonaws.com/LoginBackgroundVideo/INtownVideo.mp4';

const COUNTRIES = [
  { name: 'India', flag: '🇮🇳', code: '+91', digits: 10 },
  { name: 'USA', flag: '🇺🇸', code: '+1', digits: 10 },
  { name: 'UK', flag: '🇬🇧', code: '+44', digits: 10 },
  { name: 'UAE', flag: '🇦🇪', code: '+971', digits: 9 },
  { name: 'Australia', flag: '🇦🇺', code: '+61', digits: 9 },
];

const BackgroundContent = React.memo(function BackgroundContent() {
  if (Platform.OS === 'web') {
    return (
      <video
        src={VIDEO_URL}
        autoPlay
        loop
        muted
        playsInline
        style={{
          position: 'absolute',
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          top: 0,
          left: 0,
          zIndex: -1,
        }}
      />
    );
  }

  return (
    <View style={StyleSheet.absoluteFill}>
      <Video
        source={{ uri: VIDEO_URL }}
        style={StyleSheet.absoluteFill}
        resizeMode={ResizeMode.COVER}
        shouldPlay
        isLooping
        isMuted
      />
    </View>
  );
});

export default function LoginScreen() {
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const [selectedCountry, setSelectedCountry] = useState(COUNTRIES[0]);
  const [showCountries, setShowCountries] = useState(false);

  const handleSendOTP = async () => {
    const cleanPhone = phone.replace(/\D/g, '');

    if (cleanPhone.length !== selectedCountry.digits) {
      setPhoneError(
        `Please enter a valid ${selectedCountry.digits}-digit phone number`
      );
      return;
    }

    // Block repeated digits like 0000000000, 1111111111
    if (/^(\d)\1+$/.test(cleanPhone)) {
      setPhoneError('Please enter a valid mobile number');
      return;
    }

    // Block common sequential dummy numbers
    if (
      [
        '0123456789',
        '1234567890',
        '9876543210',
        '0987654321',
      ].includes(cleanPhone)
    ) {
      setPhoneError('Please enter a valid mobile number');
      return;
    }

    // Country-specific mobile number starting rules
    if (
      selectedCountry.name === 'India' &&
      !/^[6-9]\d{9}$/.test(cleanPhone)
    ) {
      setPhoneError('Please enter a valid Indian mobile number');
      return;
    }

    if (
      selectedCountry.name === 'USA' &&
      !/^[2-9]\d{9}$/.test(cleanPhone)
    ) {
      setPhoneError('Please enter a valid US mobile number');
      return;
    }

    if (
      selectedCountry.name === 'UK' &&
      !/^7\d{9}$/.test(cleanPhone)
    ) {
      setPhoneError('Please enter a valid UK mobile number');
      return;
    }

    if (
      selectedCountry.name === 'UAE' &&
      !/^5\d{8}$/.test(cleanPhone)
    ) {
      setPhoneError('Please enter a valid UAE mobile number');
      return;
    }

    if (
      selectedCountry.name === 'Australia' &&
      !/^4\d{8}$/.test(cleanPhone)
    ) {
      setPhoneError('Please enter a valid Australian mobile number');
      return;
    }

    setPhoneError('');
    setIsLoading(true);

    try {
      const mobileNumber = `${selectedCountry.code.replace('+', '')}${cleanPhone}`;

      await sendOtpApi(mobileNumber);

      router.push(`/otp?phone=${encodeURIComponent(mobileNumber)}`);
    } catch (err: any) {
      Alert.alert(
        'Error',
        err.message || 'Failed to send OTP. Please try again.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const inputWebStyle: any =
    Platform.OS === 'web'
      ? {
          outlineStyle: 'none',
          outlineWidth: 0,
          outlineColor: 'transparent',
        }
      : null;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <BackgroundContent />

      <View style={styles.overlay}>
        <View style={styles.centerWrap}>
          <View style={styles.headerCard}>
            <View style={styles.logoBox}>
              <Image
                source={BRAND_LOGO}
                style={styles.logo}
                resizeMode="contain"
              />
            </View>
          </View>

          <View style={styles.formWrap}>
            <View style={styles.formCard}>
              <View style={styles.inputRow}>
                <View style={styles.iconCircle}>
                  <Ionicons name="call" size={18} color="#666" />
                </View>

                {/* Country Code Selector */}
                <TouchableOpacity
                  style={styles.countrySelector}
                  onPress={() => setShowCountries(!showCountries)}
                >
                  <Text style={styles.countryText}>
                    {selectedCountry.flag} {selectedCountry.code}
                  </Text>
                  <Ionicons name="chevron-down" size={16} color="#555" />
                </TouchableOpacity>

                <TextInput
                  style={[styles.input, inputWebStyle]}
                  placeholder="Enter mobile number"
                  placeholderTextColor="#9b9b9b"
                  keyboardType="phone-pad"
                  value={phone}
                  onChangeText={(v) => {
                    const digits = v.replace(/\D/g, '').slice(
                      0,
                      selectedCountry.digits
                    );
                    setPhone(digits);
                    setPhoneError('');
                  }}
                  maxLength={selectedCountry.digits}
                />
              </View>

              {/* Country List */}
              {showCountries && (
                <View style={styles.countryList}>
                  {COUNTRIES.map((country) => (
                    <TouchableOpacity
                      key={country.code}
                      style={styles.countryItem}
                      onPress={() => {
                        setSelectedCountry(country);
                        setPhone('');
                        setPhoneError('');
                        setShowCountries(false);
                      }}
                    >
                      <Text style={styles.countryItemText}>
                        {country.flag} {country.name} ({country.code})
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {phoneError ? (
                <Text style={styles.errorText}>{phoneError}</Text>
              ) : null}

              <TouchableOpacity
                style={[styles.button, isLoading && styles.buttonDisabled]}
                onPress={handleSendOTP}
                disabled={isLoading}
              >
                {isLoading ? (
                  <View style={styles.buttonContent}>
                    <ActivityIndicator color="#fff" size="small" />
                    <Text style={styles.buttonText}> Sending OTP...</Text>
                  </View>
                ) : (
                  <Text style={styles.buttonText}>Get OTP</Text>
                )}
              </TouchableOpacity>

              <Text style={styles.smallNote}>
                You will receive a one-time password on this number
              </Text>
            </View>
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },

  centerWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },

  headerCard: {
    width: '100%',
    maxWidth: '100%',
    alignSelf: 'center',
    backgroundColor: '#fe6f09',
    marginVertical: 0,
    marginHorizontal: 32,
    borderTopLeftRadius: RADIUS,
    borderTopRightRadius: RADIUS,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    alignItems: 'center',
    paddingTop: 28,
    paddingBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 20,
    elevation: 8,
    overflow: 'hidden',
  },

  logoBox: {
    backgroundColor: '#fe6f09',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 10,
    alignSelf: 'center',
  },

  logo: {
    width: 220,
    height: 108,
  },

  formWrap: {
    width: '100%',
    maxWidth: '100%',
    alignSelf: 'center',
    marginTop: -18,
  },

  formCard: {
    width: '100%',
    maxWidth: '100%',
    alignSelf: 'center',
    backgroundColor: '#fe6f09',
    marginVertical: 0,
    marginHorizontal: 32,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: RADIUS,
    borderBottomRightRadius: RADIUS,
    paddingVertical: 20,
    paddingHorizontal: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.10,
    shadowRadius: 12,
    elevation: 6,
  },

  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F7F7F7',
    borderRadius: 10,
    height: 56,
    paddingHorizontal: 12,
    marginBottom: 18,
    borderColor: '#ececec',
    borderWidth: 1,
  },

  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },

  countrySelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginRight: 8,
  },

  countryText: {
    color: '#222',
    fontSize: 14,
    fontWeight: '600',
  },

  countryList: {
    backgroundColor: '#fff',
    borderRadius: 10,
    marginBottom: 14,
    overflow: 'hidden',
  },

  countryItem: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },

  countryItemText: {
    fontSize: 14,
    color: '#222',
  },

  input: {
    flex: 1,
    fontSize: 16,
    color: '#000',
    height: '100%',
  },

  button: {
    backgroundColor: '#E85B1A',
    height: 54,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },

  buttonDisabled: { opacity: 0.65 },

  buttonContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  buttonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
  },

  errorText: {
    color: '#FFE0CC',
    fontSize: 13,
    marginBottom: 12,
    marginTop: -8,
  },

  smallNote: {
    color: '#FFE0CC',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
  },
});
