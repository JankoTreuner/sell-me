import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import type { ImagePickerAsset } from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  API_AUTH_TOKEN,
  API_BASE_URL,
  BRANDS_URL,
  CATEGORIES_URL,
  COLORS_URL,
  fetchApi,
  ITEM_PRICE_ESTIMATION_URL,
  ITEM_SUGGESTIONS_URL,
  ITEMS_URL,
  SIZES_URL,
  STORAGE_LOCATIONS_URL,
} from './src/config/api';

type Condition = '' | 'new' | 'good' | 'fair' | 'poor';
type RootTabParamList = {
  Items: undefined;
  Create: undefined;
  Info: undefined;
};

type StatusState = {
  state: 'idle' | 'loading' | 'success' | 'error';
  message: string;
};

type InventoryItem = {
  id: number;
  user_item_id: number;
  brand: string;
  color: string;
  size: string;
  category: string;
  condition: string;
  notes: string;
  storage_location: string;
  photo: string;
  created_at: string;
};

type ItemFormState = {
  brand: string;
  color: string;
  size: string;
  category: string;
  condition: Condition;
  notes: string;
  storageLocation: string;
};

type ItemSuggestionResponse = {
  brand?: string;
  color?: string;
  category?: string;
  condition?: string;
  size?: string;
};

type ItemPriceEstimateResponse = {
  estimate_found: boolean;
  query: string;
  query_attempts: string[];
  price_source: 'active_listings' | 'sold_items';
  price_source_label: string;
  currency: string;
  estimated_low: string;
  estimated_high: string;
  sample_size: number;
  condition_filter_applied: boolean;
  detail: string;
};

const initialFormState: ItemFormState = {
  brand: '',
  color: '',
  size: '',
  category: '',
  condition: '',
  notes: '',
  storageLocation: '',
};

const conditionOptions: Array<{ value: Condition; label: string }> = [
  { value: '', label: 'Not set' },
  { value: 'new', label: 'New' },
  { value: 'good', label: 'Good' },
  { value: 'fair', label: 'Fair' },
  { value: 'poor', label: 'Poor' },
];

const initialPriceEstimateStatus: StatusState = {
  state: 'idle',
  message: 'Add at least a brand or category to estimate a price range from eBay.',
};

function formatCondition(condition: string) {
  if (!condition) {
    return 'Not set';
  }

  return conditionOptions.find((option) => option.value === condition)?.label ?? condition;
}

function getErrorMessage(payload: unknown, fallback: string) {
  if (typeof payload === 'string' && payload.trim()) {
    return payload;
  }

  if (!payload || typeof payload !== 'object') {
    return fallback;
  }

  const entries = Object.entries(payload as Record<string, unknown>).flatMap(([key, value]) => {
    const prefix = key === 'detail' ? '' : `${key.replaceAll('_', ' ')}: `;

    if (typeof value === 'string') {
      return [`${prefix}${value}`];
    }

    if (Array.isArray(value)) {
      return value.map((entry) => `${prefix}${String(entry)}`);
    }

    return [];
  });

  return entries.length > 0 ? entries.join('\n') : fallback;
}

function getAssetName(asset: ImagePickerAsset) {
  if (asset.fileName) {
    return asset.fileName;
  }

  const uriParts = asset.uri.split('/');
  return uriParts[uriParts.length - 1] || `item-photo-${Date.now()}.jpg`;
}

function getRequestFailureMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.name === 'AbortError') {
    return 'The backend did not respond in time. Check the configured API URL, token, and server availability.';
  }

  return error instanceof Error ? error.message : fallback;
}

function formatMoney(value: string, currency: string) {
  const numericValue = Number(value);

  if (!Number.isFinite(numericValue) || !currency) {
    return value;
  }

  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(numericValue);
  } catch {
    return `${value} ${currency}`;
  }
}

function formatPriceEstimateRange(estimate: ItemPriceEstimateResponse) {
  return `${formatMoney(estimate.estimated_low, estimate.currency)} - ${formatMoney(estimate.estimated_high, estimate.currency)}`;
}

function formatEstimateAttempts(attempts: string[]) {
  if (attempts.length <= 3) {
    return attempts.join(' | ');
  }

  return `${attempts.slice(0, 3).join(' | ')} | ...`;
}

const Tab = createBottomTabNavigator<RootTabParamList>();

export default function App() {
  const navigationRef = useNavigationContainerRef<RootTabParamList>();
  const [hasVisibleScreen, setHasVisibleScreen] = useState(false);
  const [startupWarningVisible, setStartupWarningVisible] = useState(false);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [itemsStatus, setItemsStatus] = useState<StatusState>({
    state: 'idle',
    message: 'Loading inventorised items for the first time.',
  });
  const [submitStatus, setSubmitStatus] = useState<StatusState>({
    state: 'idle',
    message: 'Take or choose a photo, then add any item details you want before saving.',
  });
  const [form, setForm] = useState<ItemFormState>(initialFormState);
  const [selectedAsset, setSelectedAsset] = useState<ImagePickerAsset | null>(null);
  const [brands, setBrands] = useState<string[]>([]);
  const [isAddingBrand, setIsAddingBrand] = useState(false);
  const [newBrandDraft, setNewBrandDraft] = useState('');
  const [colors, setColors] = useState<string[]>([]);
  const [isAddingColor, setIsAddingColor] = useState(false);
  const [newColorDraft, setNewColorDraft] = useState('');
  const [sizes, setSizes] = useState<string[]>([]);
  const [isAddingSize, setIsAddingSize] = useState(false);
  const [newSizeDraft, setNewSizeDraft] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCategoryDraft, setNewCategoryDraft] = useState('');
  const [storageLocations, setStorageLocations] = useState<string[]>([]);
  const [isAddingStorageLocation, setIsAddingStorageLocation] = useState(false);
  const [newStorageLocationDraft, setNewStorageLocationDraft] = useState('');
  const [deletingItemId, setDeletingItemId] = useState<number | null>(null);
  const [isSuggestingDetails, setIsSuggestingDetails] = useState(false);
  const [isEstimatingPrice, setIsEstimatingPrice] = useState(false);
  const [priceEstimateStatus, setPriceEstimateStatus] =
    useState<StatusState>(initialPriceEstimateStatus);
  const [priceEstimate, setPriceEstimate] = useState<ItemPriceEstimateResponse | null>(null);
  const [isPriceEstimateStale, setIsPriceEstimateStale] = useState(false);

  const invalidatePriceEstimate = () => {
    if (!priceEstimate) {
      return;
    }

    setIsPriceEstimateStale(true);
    setPriceEstimateStatus({
      state: 'idle',
      message: 'Item details changed. Refresh the eBay estimate to see an updated range.',
    });
  };

  const setFormValue = <K extends keyof ItemFormState>(field: K, value: ItemFormState[K]) => {
    if (
      field === 'brand' ||
      field === 'color' ||
      field === 'size' ||
      field === 'category' ||
      field === 'condition'
    ) {
      invalidatePriceEstimate();
    }

    setForm((current) => ({ ...current, [field]: value }));
  };

  const loadItems = async () => {
    setItemsStatus({
      state: 'loading',
      message: 'Loading inventorised items...',
    });

    try {
      const response = await fetchApi(ITEMS_URL);
      const payload = (await response.json()) as unknown;

      if (!response.ok) {
        throw new Error(
          getErrorMessage(payload, `Failed to load items (status ${response.status}).`),
        );
      }

      const nextItems = Array.isArray(payload) ? (payload as InventoryItem[]) : [];
      setItems(nextItems);
      setItemsStatus({
        state: 'success',
        message:
          nextItems.length === 0
            ? 'No inventorised items yet.'
            : `${nextItems.length} inventorised item${nextItems.length === 1 ? '' : 's'} loaded.`,
      });
    } catch (error) {
      setItemsStatus({
        state: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'The item list request failed for an unknown reason.',
      });
    }
  };

  useEffect(() => {
    void loadItems();
    void loadBrands();
    void loadCategories();
    void loadColors();
    void loadSizes();
    void loadStorageLocations();
  }, []);

  useEffect(() => {
    if (hasVisibleScreen) {
      setStartupWarningVisible(false);
      return;
    }

    const warningTimer = setTimeout(() => {
      setStartupWarningVisible(true);
    }, 4000);

    return () => {
      clearTimeout(warningTimer);
    };
  }, [hasVisibleScreen]);

  const loadOptionValues = async (url: string, setter: (values: string[]) => void) => {
    try {
      const response = await fetchApi(url);
      const payload = (await response.json()) as unknown;

      if (!response.ok) {
        throw new Error();
      }

      setter(Array.isArray(payload) ? payload.filter((value): value is string => typeof value === 'string') : []);
    } catch {
      setter([]);
    }
  };

  const loadBrands = async () => {
    await loadOptionValues(BRANDS_URL, setBrands);
  };

  const loadCategories = async () => {
    await loadOptionValues(CATEGORIES_URL, setCategories);
  };

  const loadColors = async () => {
    await loadOptionValues(COLORS_URL, setColors);
  };

  const loadSizes = async () => {
    await loadOptionValues(SIZES_URL, setSizes);
  };

  const loadStorageLocations = async () => {
    await loadOptionValues(STORAGE_LOCATIONS_URL, setStorageLocations);
  };

  const refreshInventoryData = async () => {
    await Promise.all([
      loadItems(),
      loadBrands(),
      loadCategories(),
      loadColors(),
      loadSizes(),
      loadStorageLocations(),
    ]);
  };

  const pickImage = async (source: 'camera' | 'library') => {
    const permission =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      setSubmitStatus({
        state: 'error',
        message:
          source === 'camera'
            ? 'Camera permission is required to take an item photo.'
            : 'Photo library permission is required to choose an item photo.',
      });
      return;
    }

    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            quality: 0.7,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            quality: 0.7,
          });

    if (result.canceled || !result.assets[0]) {
      return;
    }

    setSelectedAsset(result.assets[0]);
    setSubmitStatus({
      state: 'success',
      message: 'Photo selected. Add details if you want, then save the item.',
    });
  };

  const submitItem = async () => {
    if (!selectedAsset) {
      setSubmitStatus({
        state: 'error',
        message: 'Add a photo before saving the item.',
      });
      return;
    }

    setSubmitStatus({
      state: 'loading',
      message: 'Saving item to the backend...',
    });

    const formData = new FormData();
    const trimmedBrand = form.brand.trim();
    const trimmedColor = form.color.trim();
    const trimmedSize = form.size.trim();
    const trimmedCategory = form.category.trim();
    const trimmedNotes = form.notes.trim();
    const trimmedStorageLocation = form.storageLocation.trim();

    if (trimmedBrand) {
      formData.append('brand', trimmedBrand);
    }

    if (trimmedColor) {
      formData.append('color', trimmedColor);
    }

    if (trimmedSize) {
      formData.append('size', trimmedSize);
    }

    if (trimmedCategory) {
      formData.append('category', trimmedCategory);
    }

    if (form.condition) {
      formData.append('condition', form.condition);
    }

    if (trimmedNotes) {
      formData.append('notes', trimmedNotes);
    }

    if (trimmedStorageLocation) {
      formData.append('storage_location', trimmedStorageLocation);
    }

    formData.append(
      'photo',
      {
        uri: selectedAsset.uri,
        name: getAssetName(selectedAsset),
        type: selectedAsset.mimeType ?? 'image/jpeg',
      } as any,
    );

    try {
      const response = await fetchApi(ITEMS_URL, {
        method: 'POST',
        body: formData,
      });
      const payload = (await response.json()) as unknown;

      if (!response.ok) {
        throw new Error(
          getErrorMessage(payload, `Failed to save item (status ${response.status}).`),
        );
      }

      setForm(initialFormState);
      setSelectedAsset(null);
      setPriceEstimate(null);
      setIsPriceEstimateStale(false);
      setPriceEstimateStatus(initialPriceEstimateStatus);
      setIsAddingBrand(false);
      setNewBrandDraft('');
      setIsAddingCategory(false);
      setNewCategoryDraft('');
      setIsAddingColor(false);
      setNewColorDraft('');
      setIsAddingSize(false);
      setNewSizeDraft('');
      setIsAddingStorageLocation(false);
      setNewStorageLocationDraft('');
      setSubmitStatus({
        state: 'success',
        message: 'Item saved successfully.',
      });
      if (navigationRef.isReady()) {
        navigationRef.navigate('Items');
      }
      await refreshInventoryData();
    } catch (error) {
      setSubmitStatus({
        state: 'error',
        message: getRequestFailureMessage(error, 'Saving the item failed unexpectedly.'),
      });
    }
  };

  const suggestItemDetails = async () => {
    if (!selectedAsset) {
      setSubmitStatus({
        state: 'error',
        message: 'Add a photo before requesting AI suggestions.',
      });
      return;
    }

    setIsSuggestingDetails(true);
    setSubmitStatus({
      state: 'loading',
      message: 'Analyzing the photo for suggested details...',
    });

    const formData = new FormData();
    formData.append(
      'photo',
      {
        uri: selectedAsset.uri,
        name: getAssetName(selectedAsset),
        type: selectedAsset.mimeType ?? 'image/jpeg',
      } as any,
    );

    try {
      const response = await fetchApi(ITEM_SUGGESTIONS_URL, {
        method: 'POST',
        body: formData,
      });
      const payload = (await response.json()) as unknown;

      if (!response.ok) {
        throw new Error(
          getErrorMessage(payload, `Failed to suggest item details (status ${response.status}).`),
        );
      }

      const suggestion =
        payload && typeof payload === 'object' ? (payload as ItemSuggestionResponse) : {};

      const nextBrand =
        typeof suggestion.brand === 'string' && suggestion.brand.trim() ? suggestion.brand : null;
      const nextColor =
        typeof suggestion.color === 'string' && suggestion.color.trim() ? suggestion.color : null;
      const nextSize =
        typeof suggestion.size === 'string' && suggestion.size.trim() ? suggestion.size : null;
      const nextCategory =
        typeof suggestion.category === 'string' && suggestion.category.trim()
          ? suggestion.category
          : null;
      const nextCondition =
        suggestion.condition === 'new' ||
        suggestion.condition === 'good' ||
        suggestion.condition === 'fair' ||
        suggestion.condition === 'poor'
          ? suggestion.condition
          : null;

      setForm((current) => ({
        ...current,
        brand: nextBrand ?? current.brand,
        color: nextColor ?? current.color,
        size: nextSize ?? current.size,
        category: nextCategory ?? current.category,
        condition: nextCondition ?? current.condition,
      }));

      const updatedFields = [
        nextBrand ? 'brand' : null,
        nextColor ? 'color' : null,
        nextSize ? 'size' : null,
        nextCategory ? 'category' : null,
        nextCondition ? 'condition' : null,
      ].filter((value): value is string => Boolean(value));

      if (updatedFields.length > 0) {
        invalidatePriceEstimate();
      }

      setSubmitStatus({
        state: 'success',
        message:
          updatedFields.length > 0
            ? `AI suggested ${updatedFields.join(', ')}. Review and adjust before saving.`
            : 'AI could not confidently suggest details from that photo.',
      });
    } catch (error) {
      setSubmitStatus({
        state: 'error',
        message: getRequestFailureMessage(error, 'Requesting AI suggestions failed unexpectedly.'),
      });
    } finally {
      setIsSuggestingDetails(false);
    }
  };

  const estimateItemPrice = async () => {
    const trimmedBrand = form.brand.trim();
    const trimmedColor = form.color.trim();
    const trimmedSize = form.size.trim();
    const trimmedCategory = form.category.trim();

    if (!trimmedBrand && !trimmedCategory) {
      setPriceEstimateStatus({
        state: 'error',
        message: 'Add at least a brand or category before estimating a price range.',
      });
      return;
    }

    setIsEstimatingPrice(true);
    setPriceEstimateStatus({
      state: 'loading',
      message: 'Searching eBay for similar listings...',
    });

    try {
      const response = await fetchApi(ITEM_PRICE_ESTIMATION_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          brand: trimmedBrand,
          color: trimmedColor,
          size: trimmedSize,
          category: trimmedCategory,
          condition: form.condition,
        }),
      });
      const payload = (await response.json()) as unknown;

      if (!response.ok) {
        throw new Error(
          getErrorMessage(payload, `Failed to estimate price (status ${response.status}).`),
        );
      }

      if (!payload || typeof payload !== 'object') {
        throw new Error('The backend returned an invalid price estimate response.');
      }

      const nextEstimate = payload as ItemPriceEstimateResponse;
      setPriceEstimate(nextEstimate);
      setIsPriceEstimateStale(false);
      setPriceEstimateStatus({
        state: nextEstimate.estimate_found ? 'success' : 'error',
        message: nextEstimate.detail,
      });
    } catch (error) {
      setPriceEstimateStatus({
        state: 'error',
        message: getRequestFailureMessage(
          error,
          'Requesting a price estimate failed unexpectedly.',
        ),
      });
    } finally {
      setIsEstimatingPrice(false);
    }
  };

  const deleteItem = async (item: InventoryItem) => {
    setDeletingItemId(item.id);
    setItemsStatus({
      state: 'loading',
      message: `Deleting #${item.user_item_id}...`,
    });

    try {
      const response = await fetchApi(`${ITEMS_URL}${item.id}/`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error(`Failed to delete item (status ${response.status}).`);
      }

      await refreshInventoryData();
      setItemsStatus({
        state: 'success',
        message: `Item #${item.user_item_id} deleted.`,
      });
    } catch (error) {
      setItemsStatus({
        state: 'error',
        message: getRequestFailureMessage(error, 'Deleting the item failed unexpectedly.'),
      });
    } finally {
      setDeletingItemId(null);
    }
  };

  const confirmDeleteItem = (item: InventoryItem) => {
    Alert.alert(
      `Delete #${item.user_item_id}?`,
      'This cannot be undone.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void deleteItem(item);
          },
        },
      ],
    );
  };

  const renderItem = ({ item }: { item: InventoryItem }) => (
    <View style={styles.itemCard}>
      <Image source={{ uri: item.photo }} style={styles.itemImage} />
      <View style={styles.itemContent}>
        <View style={styles.itemHeader}>
          <Text style={styles.itemIdentifier}>#{item.user_item_id}</Text>
          <View style={styles.itemHeaderActions}>
            <Text style={styles.itemCondition}>{formatCondition(item.condition)}</Text>
            <Pressable
              onPress={() => confirmDeleteItem(item)}
              style={styles.deleteButton}
              disabled={deletingItemId === item.id}
            >
              {deletingItemId === item.id ? (
                <ActivityIndicator color="#b91c1c" size="small" />
              ) : (
                <Text style={styles.deleteButtonText}>Delete</Text>
              )}
            </Pressable>
          </View>
        </View>
        <Text style={styles.itemMeta}>Category: {item.category || 'Not set'}</Text>
        <Text style={styles.itemMeta}>Brand: {item.brand || 'Not set'}</Text>
        <Text style={styles.itemMeta}>Color: {item.color || 'Not set'}</Text>
        <Text style={styles.itemMeta}>Size: {item.size || 'Not set'}</Text>
        <Text style={styles.itemMeta}>Stored at: {item.storage_location || 'Not set'}</Text>
        {item.notes ? <Text style={styles.itemNotes}>{item.notes}</Text> : null}
        <Text style={styles.itemTimestamp}>
          Added {new Date(item.created_at).toLocaleString()}
        </Text>
      </View>
    </View>
  );

  const getSelectableOptions = (value: string, options: string[]) => {
    const normalizedSelectedValue = value.trim().toLowerCase();

    return [
      ...options,
      ...(value.trim() &&
      !options.some((option) => option.toLowerCase() === normalizedSelectedValue)
        ? [value.trim()]
        : []),
    ];
  };

  const addSelectableValueToForm = (
    formField: keyof Pick<ItemFormState, 'brand' | 'category' | 'color' | 'size' | 'storageLocation'>,
    draftValue: string,
    resetDraft: () => void,
    stopAdding: () => void,
  ) => {
    const trimmedValue = draftValue.trim();

    if (!trimmedValue) {
      return;
    }

    setFormValue(formField, trimmedValue);
    resetDraft();
    stopAdding();
  };

  const renderSelectableField = ({
    label,
    value,
    options,
    isAdding,
    draftValue,
    emptyMessage,
    addPlaceholder,
    onSelect,
    onToggleAdding,
    onChangeDraft,
    onAdd,
  }: {
    label: string;
    value: string;
    options: string[];
    isAdding: boolean;
    draftValue: string;
    emptyMessage: string;
    addPlaceholder: string;
    onSelect: (nextValue: string) => void;
    onToggleAdding: () => void;
    onChangeDraft: (nextValue: string) => void;
    onAdd: () => void;
  }) => {
    const normalizedSelectedValue = value.trim().toLowerCase();
    const selectableOptions = getSelectableOptions(value, options);

    return (
      <>
        <Text style={styles.inputLabel}>{label}</Text>
        <View style={styles.conditionRow}>
          <Pressable
            onPress={() => {
              onSelect('');
              onChangeDraft('');
            }}
            style={[
              styles.conditionChip,
              !value ? styles.conditionChipActive : null,
            ]}
          >
            <Text
              style={[
                styles.conditionChipText,
                !value ? styles.conditionChipTextActive : null,
              ]}
            >
              Not set
            </Text>
          </Pressable>
          {selectableOptions.map((option) => {
            const isSelected = normalizedSelectedValue === option.toLowerCase();

            return (
              <Pressable
                key={option}
                onPress={() => {
                  onSelect(option);
                  onChangeDraft('');
                }}
                style={[
                  styles.conditionChip,
                  isSelected ? styles.conditionChipActive : null,
                ]}
              >
                <Text
                  style={[
                    styles.conditionChipText,
                    isSelected ? styles.conditionChipTextActive : null,
                  ]}
                >
                  {option}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={onToggleAdding}
            style={[
              styles.conditionChip,
              isAdding ? styles.conditionChipActive : null,
            ]}
          >
            <Text
              style={[
                styles.conditionChipText,
                isAdding ? styles.conditionChipTextActive : null,
              ]}
            >
              +
            </Text>
          </Pressable>
        </View>
        {isAdding ? (
          <View style={styles.addCategoryRow}>
            <TextInput
              value={draftValue}
              onChangeText={onChangeDraft}
              placeholder={addPlaceholder}
              style={[styles.input, styles.addCategoryInput]}
              onSubmitEditing={onAdd}
              returnKeyType="done"
            />
            <Pressable style={styles.inlinePrimaryButton} onPress={onAdd}>
              <Text style={styles.inlinePrimaryButtonText}>Add</Text>
            </Pressable>
          </View>
        ) : null}
        {options.length === 0 ? <Text style={styles.fieldHint}>{emptyMessage}</Text> : null}
      </>
    );
  };

  const renderHeaderCard = () => (
    <View style={styles.headerCard}>
      <Text style={styles.title}>sell-me</Text>
      <Text style={styles.subtitle}>Inventarise items and browse what is already stored.</Text>
      <Text style={styles.apiLabel}>Configured API</Text>
      <Text style={styles.apiValue}>{API_BASE_URL}</Text>
      <Text style={styles.apiLabel}>API authentication</Text>
      <Text style={styles.apiValue}>{API_AUTH_TOKEN ? 'Bearer token configured' : 'No token configured'}</Text>
    </View>
  );

  const renderInfoScreen = () => (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>{renderHeaderCard()}</ScrollView>
    </SafeAreaView>
  );

  const renderCreateScreen = () => (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.card}>
            <Text style={styles.sectionTitle}>Item photo</Text>
            {selectedAsset ? (
              <Image source={{ uri: selectedAsset.uri }} style={styles.previewImage} />
            ) : (
              <View style={styles.photoPlaceholder}>
                <Text style={styles.photoPlaceholderText}>No photo selected yet.</Text>
              </View>
            )}
            <View style={styles.photoButtonRow}>
              <Pressable style={styles.secondaryButton} onPress={() => void pickImage('camera')}>
                <Text style={styles.secondaryButtonText}>Take photo</Text>
              </Pressable>
              <Pressable style={styles.secondaryButton} onPress={() => void pickImage('library')}>
                <Text style={styles.secondaryButtonText}>Choose photo</Text>
              </Pressable>
            </View>
            {selectedAsset ? (
              <Pressable
                style={[styles.secondaryButton, styles.suggestionButton]}
                onPress={() => void suggestItemDetails()}
                disabled={isSuggestingDetails}
              >
                {isSuggestingDetails ? (
                  <ActivityIndicator color="#2563eb" />
                ) : (
                  <Text style={styles.secondaryButtonText}>Suggest details (AI)</Text>
                )}
              </Pressable>
            ) : null}
            <Text style={styles.fieldHint}>
              AI suggestions are optional and only fill fields you can still review and change.
            </Text>

            <Text style={styles.sectionTitle}>Item details</Text>
            {renderSelectableField({
              label: 'Brand',
              value: form.brand,
              options: brands,
              isAdding: isAddingBrand,
              draftValue: newBrandDraft,
              emptyMessage: 'No saved brands yet.',
              addPlaceholder: 'Add brand',
              onSelect: (nextValue) => {
                setFormValue('brand', nextValue);
                setIsAddingBrand(false);
              },
              onToggleAdding: () => setIsAddingBrand((current) => !current),
              onChangeDraft: setNewBrandDraft,
              onAdd: () =>
                addSelectableValueToForm('brand', newBrandDraft, () => setNewBrandDraft(''), () =>
                  setIsAddingBrand(false),
                ),
            })}

            {renderSelectableField({
              label: 'Color',
              value: form.color,
              options: colors,
              isAdding: isAddingColor,
              draftValue: newColorDraft,
              emptyMessage: 'No saved colors yet.',
              addPlaceholder: 'Add color',
              onSelect: (nextValue) => {
                setFormValue('color', nextValue);
                setIsAddingColor(false);
              },
              onToggleAdding: () => setIsAddingColor((current) => !current),
              onChangeDraft: setNewColorDraft,
              onAdd: () =>
                addSelectableValueToForm('color', newColorDraft, () => setNewColorDraft(''), () =>
                  setIsAddingColor(false),
                ),
            })}

            {renderSelectableField({
              label: 'Size',
              value: form.size,
              options: sizes,
              isAdding: isAddingSize,
              draftValue: newSizeDraft,
              emptyMessage: 'No saved sizes yet.',
              addPlaceholder: 'Add size',
              onSelect: (nextValue) => {
                setFormValue('size', nextValue);
                setIsAddingSize(false);
              },
              onToggleAdding: () => setIsAddingSize((current) => !current),
              onChangeDraft: setNewSizeDraft,
              onAdd: () =>
                addSelectableValueToForm('size', newSizeDraft, () => setNewSizeDraft(''), () =>
                  setIsAddingSize(false),
                ),
            })}

            {renderSelectableField({
              label: 'Category',
              value: form.category,
              options: categories,
              isAdding: isAddingCategory,
              draftValue: newCategoryDraft,
              emptyMessage: 'No saved category tags yet.',
              addPlaceholder: 'Add category tag',
              onSelect: (nextValue) => {
                setFormValue('category', nextValue);
                setIsAddingCategory(false);
              },
              onToggleAdding: () => setIsAddingCategory((current) => !current),
              onChangeDraft: setNewCategoryDraft,
              onAdd: () =>
                addSelectableValueToForm(
                  'category',
                  newCategoryDraft,
                  () => setNewCategoryDraft(''),
                  () => setIsAddingCategory(false),
                ),
            })}

            <Text style={styles.inputLabel}>Condition</Text>
            <View style={styles.conditionRow}>
              {conditionOptions.map((option) => (
                <Pressable
                  key={option.value}
                  onPress={() => setFormValue('condition', option.value)}
                  style={[
                    styles.conditionChip,
                    form.condition === option.value ? styles.conditionChipActive : null,
                  ]}
                >
                  <Text
                    style={[
                      styles.conditionChipText,
                      form.condition === option.value ? styles.conditionChipTextActive : null,
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {renderSelectableField({
              label: 'Storage information',
              value: form.storageLocation,
              options: storageLocations,
              isAdding: isAddingStorageLocation,
              draftValue: newStorageLocationDraft,
              emptyMessage: 'No saved storage locations yet.',
              addPlaceholder: 'Add storage information',
              onSelect: (nextValue) => {
                setFormValue('storageLocation', nextValue);
                setIsAddingStorageLocation(false);
              },
              onToggleAdding: () => setIsAddingStorageLocation((current) => !current),
              onChangeDraft: setNewStorageLocationDraft,
              onAdd: () =>
                addSelectableValueToForm(
                  'storageLocation',
                  newStorageLocationDraft,
                  () => setNewStorageLocationDraft(''),
                  () => setIsAddingStorageLocation(false),
                ),
            })}

            <Text style={styles.inputLabel}>Notes</Text>
            <TextInput
              value={form.notes}
              onChangeText={(value) => setFormValue('notes', value)}
              placeholder="Missing one gas cartridge adapter"
              style={[styles.input, styles.multilineInput]}
              multiline
              textAlignVertical="top"
            />

            <Text style={styles.sectionTitle}>Price estimate</Text>
            <Text style={styles.fieldHint}>
              Searches eBay with the current brand, category, size, color, and condition.
            </Text>
            <Pressable
              style={styles.secondaryButton}
              onPress={() => void estimateItemPrice()}
              disabled={isEstimatingPrice}
            >
              {isEstimatingPrice ? (
                <ActivityIndicator color="#2563eb" />
              ) : (
                <Text style={styles.secondaryButtonText}>Estimate price (eBay)</Text>
              )}
            </Pressable>
            <View style={styles.statusRow}>
              {priceEstimateStatus.state === 'loading' ? (
                <ActivityIndicator color="#2563eb" />
              ) : null}
              <Text
                style={[
                  styles.statusText,
                  priceEstimateStatus.state === 'error' ? styles.errorText : null,
                  priceEstimateStatus.state === 'success' ? styles.successText : null,
                ]}
              >
                {priceEstimateStatus.message}
              </Text>
            </View>
            {priceEstimate ? (
              <View
                style={[
                  styles.estimateCard,
                  isPriceEstimateStale ? styles.estimateCardStale : null,
                ]}
              >
                <Text style={styles.estimateLabel}>eBay estimate</Text>
                {priceEstimate.estimate_found ? (
                  <Text style={styles.estimateRange}>{formatPriceEstimateRange(priceEstimate)}</Text>
                ) : (
                  <Text style={styles.estimateUnavailableText}>No comparable listings found.</Text>
                )}
                <Text style={styles.estimateMeta}>{priceEstimate.price_source_label}</Text>
                {priceEstimate.query ? (
                  <Text style={styles.estimateMeta}>Matched query: {priceEstimate.query}</Text>
                ) : null}
                {!priceEstimate.estimate_found && priceEstimate.query_attempts.length > 0 ? (
                  <Text style={styles.estimateMeta}>
                    Tried: {formatEstimateAttempts(priceEstimate.query_attempts)}
                  </Text>
                ) : null}
                {priceEstimate.condition_filter_applied ? (
                  <Text style={styles.estimateMeta}>Condition filter applied</Text>
                ) : null}
                {isPriceEstimateStale ? (
                  <Text style={[styles.estimateWarning, styles.errorText]}>
                    The estimate is stale because pricing details changed.
                  </Text>
                ) : null}
              </View>
            ) : null}

            <Pressable style={styles.primaryButton} onPress={() => void submitItem()}>
              <Text style={styles.primaryButtonText}>Save item</Text>
            </Pressable>

            <View style={styles.statusRow}>
              {submitStatus.state === 'loading' ? (
                <ActivityIndicator color="#2563eb" />
              ) : null}
              <Text
                style={[
                  styles.statusText,
                  submitStatus.state === 'error' ? styles.errorText : null,
                  submitStatus.state === 'success' ? styles.successText : null,
                ]}
              >
                {submitStatus.message}
              </Text>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
  );

  const renderListScreen = () => (
    <SafeAreaView style={styles.container}>
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        onRefresh={() => void refreshInventoryData()}
        refreshing={itemsStatus.state === 'loading'}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View style={styles.card}>
            <View style={styles.listHeader}>
              <Text style={styles.sectionTitle}>Inventorised items</Text>
              <Pressable
                onPress={() => {
                  if (navigationRef.isReady()) {
                    navigationRef.navigate('Create');
                  }
                }}
                style={styles.inlinePrimaryButton}
              >
                <Text style={styles.inlinePrimaryButtonText}>Add item</Text>
              </Pressable>
            </View>
            <View style={styles.statusRow}>
              {itemsStatus.state === 'loading' ? <ActivityIndicator color="#2563eb" /> : null}
              <Text
                style={[
                  styles.statusText,
                  itemsStatus.state === 'error' ? styles.errorText : null,
                  itemsStatus.state === 'success' ? styles.successText : null,
                ]}
              >
                {itemsStatus.message}
              </Text>
            </View>
          </View>
        }
        ListEmptyComponent={
          itemsStatus.state === 'loading' ? null : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyStateTitle}>No items yet</Text>
              <Text style={styles.emptyStateText}>
                Create the first item to start building the inventory.
              </Text>
            </View>
          )
        }
      />
    </SafeAreaView>
  );

  return (
    <View style={styles.appRoot}>
      <NavigationContainer
        ref={navigationRef}
        onReady={() => {
          setHasVisibleScreen(true);
          setStartupWarningVisible(false);
        }}
      >
        <Tab.Navigator
          initialRouteName="Items"
          screenOptions={({ route }) => ({
            headerShown: false,
            tabBarActiveTintColor: '#2563eb',
            tabBarInactiveTintColor: '#64748b',
            tabBarIcon: ({ color, size, focused }) => {
              const iconName =
                route.name === 'Items'
                  ? focused
                    ? 'list'
                    : 'list-outline'
                  : route.name === 'Create'
                    ? focused
                      ? 'add-circle'
                      : 'add-circle-outline'
                    : focused
                      ? 'information-circle'
                      : 'information-circle-outline';

              return <Ionicons name={iconName} size={size} color={color} />;
            },
          })}
        >
          <Tab.Screen name="Items" options={{ title: 'Items' }}>
            {renderListScreen}
          </Tab.Screen>
          <Tab.Screen name="Create" options={{ title: 'Create item' }}>
            {renderCreateScreen}
          </Tab.Screen>
          <Tab.Screen name="Info" options={{ title: 'Info' }}>
            {renderInfoScreen}
          </Tab.Screen>
        </Tab.Navigator>
        <StatusBar style="auto" />
      </NavigationContainer>
      {!hasVisibleScreen ? (
        <View style={styles.startupOverlay}>
          <View style={styles.startupCard}>
            <Text style={styles.title}>sell-me</Text>
            <Text style={styles.subtitle}>
              {startupWarningVisible
                ? 'The app is still starting. This usually means the first real screen did not finish rendering yet.'
                : 'Starting the app...'}
            </Text>
            <View style={styles.statusRow}>
              {!startupWarningVisible ? <ActivityIndicator color="#2563eb" /> : null}
              <Text style={[styles.statusText, startupWarningVisible ? styles.errorText : null]}>
                {startupWarningVisible
                  ? 'Startup is taking longer than expected. Check the build configuration, device logs, and the configured API below.'
                  : itemsStatus.message}
              </Text>
            </View>
            <Text style={styles.apiLabel}>Configured API</Text>
            <Text style={styles.apiValue}>{API_BASE_URL}</Text>
            <Text style={styles.apiLabel}>API authentication</Text>
            <Text style={styles.apiValue}>{API_AUTH_TOKEN ? 'Bearer token configured' : 'No token configured'}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  appRoot: {
    flex: 1,
    backgroundColor: '#111827',
  },
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  startupOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#111827',
    justifyContent: 'center',
    padding: 20,
  },
  startupCard: {
    borderRadius: 16,
    backgroundColor: '#ffffff',
    padding: 20,
    gap: 12,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 3,
  },
  headerCard: {
    margin: 16,
    marginBottom: 0,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    padding: 20,
    gap: 12,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 3,
  },
  scrollContent: {
    padding: 16,
    paddingTop: 12,
    paddingBottom: 40,
  },
  listContent: {
    padding: 16,
    paddingTop: 12,
    paddingBottom: 40,
    gap: 12,
  },
  card: {
    borderRadius: 16,
    backgroundColor: '#ffffff',
    padding: 20,
    gap: 12,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 3,
  },
  title: {
    fontSize: 32,
    fontWeight: '700',
    color: '#0f172a',
  },
  subtitle: {
    fontSize: 16,
    lineHeight: 24,
    color: '#334155',
  },
  apiLabel: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.5,
    color: '#64748b',
    textTransform: 'uppercase',
  },
  apiValue: {
    fontSize: 15,
    color: '#0f172a',
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0f172a',
  },
  photoPlaceholder: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderStyle: 'dashed',
    minHeight: 220,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
    padding: 24,
  },
  photoPlaceholderText: {
    color: '#64748b',
    textAlign: 'center',
  },
  previewImage: {
    width: '100%',
    height: 220,
    borderRadius: 16,
    backgroundColor: '#e2e8f0',
  },
  photoButtonRow: {
    flexDirection: 'row',
    gap: 12,
  },
  secondaryButton: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 16,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: '#ffffff',
  },
  suggestionButton: {
    flex: 0,
  },
  secondaryButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0f172a',
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    backgroundColor: '#ffffff',
    color: '#0f172a',
  },
  multilineInput: {
    minHeight: 110,
  },
  fieldHint: {
    marginTop: -4,
    color: '#64748b',
    lineHeight: 20,
  },
  estimateCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#bfdbfe',
    backgroundColor: '#eff6ff',
    padding: 16,
    gap: 6,
  },
  estimateCardStale: {
    borderColor: '#fecaca',
    backgroundColor: '#fff7ed',
  },
  estimateLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: '#1d4ed8',
    textTransform: 'uppercase',
  },
  estimateRange: {
    fontSize: 24,
    fontWeight: '700',
    color: '#0f172a',
  },
  estimateUnavailableText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
  },
  estimateMeta: {
    color: '#334155',
    lineHeight: 20,
  },
  estimateWarning: {
    marginTop: 4,
    fontWeight: '600',
  },
  conditionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  addCategoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
  },
  addCategoryInput: {
    flex: 1,
    marginBottom: 0,
  },
  conditionChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#ffffff',
  },
  conditionChipActive: {
    borderColor: '#2563eb',
    backgroundColor: '#dbeafe',
  },
  conditionChipText: {
    color: '#334155',
    fontWeight: '600',
  },
  conditionChipTextActive: {
    color: '#1d4ed8',
  },
  primaryButton: {
    borderRadius: 12,
    backgroundColor: '#2563eb',
    paddingHorizontal: 16,
    paddingVertical: 16,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  statusRow: {
    minHeight: 24,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  statusText: {
    flex: 1,
    color: '#334155',
    lineHeight: 22,
  },
  successText: {
    color: '#047857',
  },
  errorText: {
    color: '#b91c1c',
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  inlinePrimaryButton: {
    borderRadius: 999,
    backgroundColor: '#2563eb',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  inlinePrimaryButtonText: {
    color: '#ffffff',
    fontWeight: '700',
  },
  itemCard: {
    flexDirection: 'row',
    gap: 14,
    borderRadius: 16,
    backgroundColor: '#ffffff',
    padding: 14,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.05,
    shadowRadius: 18,
    elevation: 2,
  },
  itemImage: {
    width: 96,
    height: 96,
    borderRadius: 12,
    backgroundColor: '#e2e8f0',
  },
  itemContent: {
    flex: 1,
    gap: 4,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  itemHeaderActions: {
    alignItems: 'flex-end',
    gap: 8,
  },
  itemIdentifier: {
    color: '#2563eb',
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
  },
  itemCondition: {
    color: '#2563eb',
    fontWeight: '700',
  },
  deleteButton: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#fecaca',
    backgroundColor: '#fef2f2',
    minWidth: 74,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  deleteButtonText: {
    color: '#b91c1c',
    fontWeight: '700',
  },
  itemMeta: {
    color: '#334155',
    lineHeight: 20,
  },
  itemNotes: {
    color: '#475569',
    lineHeight: 20,
  },
  itemTimestamp: {
    marginTop: 2,
    color: '#64748b',
    fontSize: 12,
  },
  emptyState: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderStyle: 'dashed',
    padding: 24,
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ffffff',
  },
  emptyStateTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
  },
  emptyStateText: {
    color: '#475569',
    textAlign: 'center',
    lineHeight: 22,
  },
});
