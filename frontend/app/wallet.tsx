
import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
} from "react-native";
import { useLocalSearchParams, useFocusEffect } from "expo-router";
import { INTOWN_API_BASE } from "../utils/api";

const WalletScreen = () => {
  const params = useLocalSearchParams<{
    walletToken?: string;
    customerId?: string;
  }>();

  const walletToken = String(params.walletToken || "");
  const customerId = String(params.customerId || "");

  const [balance, setBalance] = useState("0.00");
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const baseUrl = INTOWN_API_BASE
    .replace(/\/+$/, "")
    .replace(/\/IN$/i, "");

  const headers = {
    Accept: "application/json",
    Authorization: `Bearer ${walletToken}`,
    customerId,
  };

  const getWalletData = async () => {
    if (!walletToken || !customerId) {
      Alert.alert("Authentication Required", "Wallet token or customer ID is missing.");
      return;
    }

    try {
      setLoading(true);

      const [walletResponse, transactionResponse] = await Promise.all([
        fetch(
          `${baseUrl}/IN/wallet/customers/${encodeURIComponent(customerId)}/wallet`,
          { method: "GET", headers }
        ),
        fetch(
          `${baseUrl}/IN/wallet/customers/${encodeURIComponent(customerId)}/payments`,
          { method: "GET", headers }
        ),
      ]);

      const walletData = await walletResponse.json();
      const transactionData = await transactionResponse.json();

      if (!walletResponse.ok) {
        throw new Error(walletData?.message || "Unable to load wallet.");
      }

      const wallet =
        walletData?.wallet ||
        walletData?.data?.wallet ||
        walletData?.data ||
        walletData;

      const amount =
        wallet?.availableBalance ??
        wallet?.walletBalance ??
        wallet?.cashbackBalance ??
        wallet?.totalBalance ??
        wallet?.balance;

      if (amount !== undefined && amount !== null) {
        setBalance(Number(amount).toFixed(2));
      }

      if (transactionResponse.ok) {
        const list =
          Array.isArray(transactionData) ? transactionData :
          Array.isArray(transactionData?.data) ? transactionData.data :
          Array.isArray(transactionData?.payments) ? transactionData.payments :
          Array.isArray(transactionData?.data?.payments) ? transactionData.data.payments :
          [];

        setTransactions(list);
      } else {
        setTransactions([]);
      }
    } catch (error: any) {
      Alert.alert("Wallet Error", error?.message || "Unable to load wallet.");
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      getWalletData();
    }, [walletToken, customerId])
  );

  const formatDate = (value: string) => {
    if (!value) return "";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Text style={styles.title}>My Wallet</Text>
      <Text style={styles.subtitle}>Your cashback wallet</Text>

      <View style={styles.balanceCard}>
        <Text style={styles.balanceLabel}>Available Balance</Text>
        {loading ? (
          <ActivityIndicator color="#FFFFFF" size="large" />
        ) : (
          <Text style={styles.balance}>₹{balance}</Text>
        )}
        <Text style={styles.customerId}>Customer ID: {customerId}</Text>
      </View>

      <TouchableOpacity
        style={styles.refreshButton}
        onPress={getWalletData}
        disabled={loading}
      >
        <Text style={styles.refreshText}>
          {loading ? "Loading..." : "Refresh"}
        </Text>
      </TouchableOpacity>

      <View style={styles.historyHeader}>
        <Text style={styles.historyTitle}>Transaction History</Text>
        <Text style={styles.historyCount}>{transactions.length} transactions</Text>
      </View>

      {loading && transactions.length === 0 ? (
        <ActivityIndicator color="#F58220" style={{ marginTop: 25 }} />
      ) : transactions.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>No Transactions Yet</Text>
          <Text style={styles.emptyText}>
            Your wallet transactions will appear here.
          </Text>
        </View>
      ) : (
        transactions.map((item, index) => {
          const amount =
            item?.amount ??
            item?.transactionAmount ??
            item?.paymentAmount ??
            0;

          const title =
            item?.description ??
            item?.transactionType ??
            item?.paymentType ??
            item?.type ??
            "Wallet Transaction";

          const status = item?.status ?? item?.paymentStatus ?? "";
          const date =
            item?.createdAt ??
            item?.transactionDate ??
            item?.paymentDate ??
            "";

          return (
            <View key={String(item?.paymentRef ?? item?.id ?? index)} style={styles.transactionCard}>
              <View style={styles.transactionInfo}>
                <Text style={styles.transactionTitle}>{String(title)}</Text>
                <Text style={styles.transactionDate}>{formatDate(date)}</Text>
                {!!status && (
                  <Text style={styles.status}>{String(status)}</Text>
                )}
              </View>
              <Text style={styles.transactionAmount}>
                ₹{Number(amount).toFixed(2)}
              </Text>
            </View>
          );
        })
      )}
    </ScrollView>
  );
};

export default WalletScreen;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#FFF8F1",
  },
  container: {
    padding: 20,
    paddingBottom: 40,
  },
  title: {
    fontSize: 27,
    fontWeight: "800",
    color: "#252525",
  },
  subtitle: {
    fontSize: 14,
    color: "#777777",
    marginTop: 5,
    marginBottom: 22,
  },
  balanceCard: {
    backgroundColor: "#F58220",
    borderRadius: 22,
    padding: 25,
    minHeight: 165,
    justifyContent: "center",
    elevation: 4,
  },
  balanceLabel: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
  },
  balance: {
    color: "#FFFFFF",
    fontSize: 38,
    fontWeight: "900",
    marginTop: 12,
  },
  customerId: {
    color: "#FFFFFF",
    fontSize: 12,
    marginTop: 12,
  },
  refreshButton: {
    alignSelf: "flex-end",
    padding: 12,
  },
  refreshText: {
    color: "#F58220",
    fontWeight: "700",
  },
  historyHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 15,
    marginBottom: 14,
  },
  historyTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: "#292929",
  },
  historyCount: {
    fontSize: 12,
    color: "#888888",
  },
  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 25,
    alignItems: "center",
    marginTop: 5,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#333333",
  },
  emptyText: {
    fontSize: 13,
    color: "#888888",
    marginTop: 8,
    textAlign: "center",
  },
  transactionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 15,
    padding: 17,
    marginBottom: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    elevation: 2,
  },
  transactionInfo: {
    flex: 1,
    marginRight: 10,
  },
  transactionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#333333",
  },
  transactionDate: {
    fontSize: 12,
    color: "#888888",
    marginTop: 6,
  },
  status: {
    fontSize: 11,
    color: "#F58220",
    fontWeight: "700",
    marginTop: 5,
  },
  transactionAmount: {
    fontSize: 16,
    fontWeight: "800",
    color: "#333333",
  },
});
