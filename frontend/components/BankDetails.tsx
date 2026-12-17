import { useState } from 'react';
import {
  Alert,
  Image,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { LegalDocumentModal } from './LegalDocumentModal';
import { LEGAL_CONTENT } from '../utils/legalContent';
import { styles } from '../styles/register-merchant.styles';

export type KycDocumentKey =
  | 'aadhaarFront'
  | 'aadhaarBack'
  | 'panCard'
  | 'cancelledCheque'
  | 'bankPassbook';

interface BankDetailsProps {
  accountHolderName: string;
  accountNumber: string;
  confirmAccountNumber: string;
  ifscCode: string;
  documents: Partial<Record<KycDocumentKey, string>>;
  agreedToTerms: boolean;
  agreedToPrivacyConsent: boolean;
  errors: Record<string, string>;
  disabled: boolean;
  onAccountHolderNameChange: (value: string) => void;
  onAccountNumberChange: (value: string) => void;
  onConfirmAccountNumberChange: (value: string) => void;
  onIfscCodeChange: (value: string) => void;
  onDocumentsChange: (documents: Partial<Record<KycDocumentKey, string>>) => void;
  onTermsChange: (value: boolean) => void;
  onPrivacyConsentChange: (value: boolean) => void;
}

const DOCUMENTS: [KycDocumentKey, string][] = [
  ['aadhaarFront', 'Aadhaar Card Front'],
  ['aadhaarBack', 'Aadhaar Card Back'],
  ['panCard', 'PAN Card'],
  ['cancelledCheque', 'Cancelled Cheque'],
  ['bankPassbook', 'Bank Passbook'],
];

export function BankDetails({
  accountHolderName,
  accountNumber,
  confirmAccountNumber,
  ifscCode,
  documents,
  agreedToTerms,
  agreedToPrivacyConsent,
  errors,
  disabled,
  onAccountHolderNameChange,
  onAccountNumberChange,
  onConfirmAccountNumberChange,
  onIfscCodeChange,
  onDocumentsChange,
  onTermsChange,
  onPrivacyConsentChange,
}: BankDetailsProps) {
  const [showTerms, setShowTerms] = useState(false);

  const handleConsentChange = (value: boolean) => {
    onTermsChange(value);
    onPrivacyConsentChange(value);
  };

  const captureDocument = async (key: KycDocumentKey, label: string) => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();

    if (!permission.granted) {
      Alert.alert(
        'Permission Required',
        `Allow camera access to capture ${label}.`
      );
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      quality: 0.5,
      allowsEditing: true,
      base64: false,
    });

    if (!result.canceled && result.assets?.[0]?.uri) {
      onDocumentsChange({
        ...documents,
        [key]: result.assets[0].uri,
      });
    }
  };

  const retakeDocument = (key: KycDocumentKey) => {
    const next = { ...documents };
    delete next[key];
    onDocumentsChange(next);
  };

  return (
    <>
      <View style={styles.sectionHeader}>
        <Ionicons name="card-outline" size={18} color="#FF8A00" />
        <Text style={styles.sectionTitle}>Bank Details</Text>
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>Name as per Bank Account *</Text>
        <TextInput
          style={[
            styles.input,
            errors.bankAccountName && styles.inputError,
          ]}
          value={accountHolderName}
          onChangeText={onAccountHolderNameChange}
          editable={!disabled}
        />
        {errors.bankAccountName && (
          <Text style={styles.errorText}>
            {errors.bankAccountName}
          </Text>
        )}
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>Bank Account Number *</Text>
        <TextInput
          style={[
            styles.input,
            errors.bankAccountNumber && styles.inputError,
          ]}
          value={accountNumber}
          onChangeText={(value) =>
            onAccountNumberChange(value.replace(/[^0-9]/g, ''))
          }
          keyboardType="number-pad"
          secureTextEntry
          editable={!disabled}
        />
        {errors.bankAccountNumber && (
          <Text style={styles.errorText}>
            {errors.bankAccountNumber}
          </Text>
        )}
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>Confirm Bank Account Number *</Text>
        <TextInput
          style={[
            styles.input,
            errors.confirmBankAccountNumber && styles.inputError,
          ]}
          value={confirmAccountNumber}
          onChangeText={(value) =>
            onConfirmAccountNumberChange(value.replace(/[^0-9]/g, ''))
          }
          keyboardType="number-pad"
          secureTextEntry
          editable={!disabled}
        />
        {errors.confirmBankAccountNumber && (
          <Text style={styles.errorText}>
            {errors.confirmBankAccountNumber}
          </Text>
        )}
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>Bank IFSC Code *</Text>
        <TextInput
          style={[
            styles.input,
            errors.bankIfsc && styles.inputError,
          ]}
          value={ifscCode}
          onChangeText={(value) =>
            onIfscCodeChange(
              value
                .replace(/[^A-Za-z0-9]/g, '')
                .toUpperCase()
                .slice(0, 11)
            )
          }
          maxLength={11}
          autoCapitalize="characters"
          editable={!disabled}
        />
        {errors.bankIfsc && (
          <Text style={styles.errorText}>{errors.bankIfsc}</Text>
        )}
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>KYC Documents</Text>

        {DOCUMENTS.map(([key, label]) => (
          <View key={key} style={{ marginTop: 10 }}>
            {documents[key] ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                }}
              >
                <Image
                  source={{ uri: documents[key] }}
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: 8,
                    marginRight: 10,
                  }}
                />

                <TouchableOpacity
                  style={styles.imageButton}
                  onPress={() => retakeDocument(key)}
                  disabled={disabled}
                >
                  <Text style={styles.imageButtonText}>
                    Retake {label}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.imageButton}
                onPress={() => captureDocument(key, label)}
                disabled={disabled}
              >
                <Ionicons
                  name="camera"
                  size={18}
                  color="#FF8A00"
                />
                <Text style={styles.imageButtonText}>
                  Capture {label}
                </Text>
              </TouchableOpacity>
            )}

            <Text style={styles.helperText}>
              {label}:{' '}
              {documents[key]
                ? 'Captured - upload pending backend approval'
                : 'Not Uploaded'}
            </Text>
          </View>
        ))}
      </View>

      {/* Single Terms & Privacy Consent Switch */}
      <View style={styles.row}>
        <Switch
          value={agreedToTerms && agreedToPrivacyConsent}
          onValueChange={handleConsentChange}
          disabled={disabled}
          testID="merchant-consent-switch"
        />

        <Text style={{ marginLeft: 8, flex: 1, color: '#1A1A1A' }}>
          I accept the{' '}
          <Text
            onPress={() => setShowTerms(true)}
            accessibilityRole="link"
            style={{
              color: '#F58200',
              textDecorationLine: 'underline',
              fontWeight: '600',
            }}
            testID="merchant-registration-terms-link"
          >
            Terms & Conditions
          </Text>
          {' '}and{' '}
          <Text
            onPress={() => setShowTerms(true)}
            accessibilityRole="link"
            style={{
              color: '#F58200',
              textDecorationLine: 'underline',
              fontWeight: '600',
            }}
          >
            Privacy Policy
          </Text>
        </Text>
      </View>

      {(errors.terms || errors.privacyConsent) && (
        <Text style={styles.errorText}>
          {errors.terms || errors.privacyConsent}
        </Text>
      )}

      <Text style={styles.helperText}>
        Captured identity documents are previewed locally only. Complete bank
        details and documents are not stored in AsyncStorage or application
        logs.
      </Text>

      <LegalDocumentModal
        visible={showTerms}
        onClose={() => setShowTerms(false)}
        title="Terms & Conditions"
        html={LEGAL_CONTENT.terms}
      />
    </>
  );
}
