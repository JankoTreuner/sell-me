import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import type { ImagePickerAsset } from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  ActivityIndicator,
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
  API_BASE_URL,
  CATEGORIES_URL,
  ITEMS_URL,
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
  name: string;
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
  name: string;
  brand: string;
  color: string;
  size: string;
  category: string;
  condition: Condition;
  notes: string;
  storageLocation: string;
};

const initialFormState: ItemFormState = {
  name: '',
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
    if (typeof value === 'string') {
      return [`${key.replaceAll('_', ' ')}: ${value}`];
    }

    if (Array.isArray(value)) {
      return value.map((entry) => `${key.replaceAll('_', ' ')}: ${String(entry)}`);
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

const Tab = createBottomTabNavigator<RootTabParamList>();

export default function App() {
  const navigationRef = useNavigationContainerRef<RootTabParamList>();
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
  const [categories, setCategories] = useState<string[]>([]);
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCategoryDraft, setNewCategoryDraft] = useState('');
  const [storageLocations, setStorageLocations] = useState<string[]>([]);
  const [isAddingStorageLocation, setIsAddingStorageLocation] = useState(false);
  const [newStorageLocationDraft, setNewStorageLocationDraft] = useState('');

  const loadItems = async () => {
    setItemsStatus({
      state: 'loading',
      message: 'Loading inventorised items...',
    });

    try {
      const response = await fetch(ITEMS_URL);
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
    void loadCategories();
    void loadStorageLocations();
  }, []);

  const loadCategories = async () => {
    try {
      const response = await fetch(CATEGORIES_URL);
      const payload = (await response.json()) as unknown;

      if (!response.ok) {
        throw new Error();
      }

      setCategories(Array.isArray(payload) ? payload.filter((value): value is string => typeof value === 'string') : []);
    } catch {
      setCategories([]);
    }
  };

  const loadStorageLocations = async () => {
    try {
      const response = await fetch(STORAGE_LOCATIONS_URL);
      const payload = (await response.json()) as unknown;

      if (!response.ok) {
        throw new Error();
      }

      setStorageLocations(
        Array.isArray(payload) ? payload.filter((value): value is string => typeof value === 'string') : [],
      );
    } catch {
      setStorageLocations([]);
    }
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
    const trimmedName = form.name.trim();
    const trimmedBrand = form.brand.trim();
    const trimmedColor = form.color.trim();
    const trimmedSize = form.size.trim();
    const trimmedCategory = form.category.trim();
    const trimmedNotes = form.notes.trim();
    const trimmedStorageLocation = form.storageLocation.trim();

    if (trimmedName) {
      formData.append('name', trimmedName);
    }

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
      const response = await fetch(ITEMS_URL, {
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
      setIsAddingCategory(false);
      setNewCategoryDraft('');
      setIsAddingStorageLocation(false);
      setNewStorageLocationDraft('');
      setSubmitStatus({
        state: 'success',
        message: 'Item saved successfully.',
      });
      if (navigationRef.isReady()) {
        navigationRef.navigate('Items');
      }
      await Promise.all([loadItems(), loadCategories(), loadStorageLocations()]);
    } catch (error) {
      setSubmitStatus({
        state: 'error',
        message:
          error instanceof Error ? error.message : 'Saving the item failed unexpectedly.',
      });
    }
  };

  const renderItem = ({ item }: { item: InventoryItem }) => (
    <View style={styles.itemCard}>
      <Image source={{ uri: item.photo }} style={styles.itemImage} />
      <View style={styles.itemContent}>
        <View style={styles.itemHeader}>
          <View style={styles.itemTitleBlock}>
            <Text style={styles.itemIdentifier}>#{item.user_item_id}</Text>
            <Text style={styles.itemTitle}>{item.name || 'Untitled item'}</Text>
          </View>
          <Text style={styles.itemCondition}>{formatCondition(item.condition)}</Text>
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

  const normalizedSelectedCategory = form.category.trim().toLowerCase();
  const categoryOptions = [
    ...categories,
    ...(form.category.trim() &&
    !categories.some((category) => category.toLowerCase() === normalizedSelectedCategory)
      ? [form.category.trim()]
      : []),
  ];

  const addCategoryToForm = () => {
    const trimmedCategory = newCategoryDraft.trim();

    if (!trimmedCategory) {
      return;
    }

    setForm((current) => ({ ...current, category: trimmedCategory }));
    setNewCategoryDraft('');
    setIsAddingCategory(false);
  };

  const normalizedSelectedStorageLocation = form.storageLocation.trim().toLowerCase();
  const storageLocationOptions = [
    ...storageLocations,
    ...(form.storageLocation.trim() &&
    !storageLocations.some(
      (storageLocation) => storageLocation.toLowerCase() === normalizedSelectedStorageLocation,
    )
      ? [form.storageLocation.trim()]
      : []),
  ];

  const addStorageLocationToForm = () => {
    const trimmedStorageLocation = newStorageLocationDraft.trim();

    if (!trimmedStorageLocation) {
      return;
    }

    setForm((current) => ({ ...current, storageLocation: trimmedStorageLocation }));
    setNewStorageLocationDraft('');
    setIsAddingStorageLocation(false);
  };

  const renderHeaderCard = () => (
    <View style={styles.headerCard}>
      <Text style={styles.title}>sell-me</Text>
      <Text style={styles.subtitle}>Inventarise items and browse what is already stored.</Text>
      <Text style={styles.apiLabel}>Configured API</Text>
      <Text style={styles.apiValue}>{API_BASE_URL}</Text>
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

            <Text style={styles.sectionTitle}>Item details</Text>
            <Text style={styles.inputLabel}>Name</Text>
            <TextInput
              value={form.name}
              onChangeText={(value) => setForm((current) => ({ ...current, name: value }))}
              placeholder="Camping stove"
              style={styles.input}
            />

            <Text style={styles.inputLabel}>Brand</Text>
            <TextInput
              value={form.brand}
              onChangeText={(value) => setForm((current) => ({ ...current, brand: value }))}
              placeholder="MSR"
              style={styles.input}
            />

            <Text style={styles.inputLabel}>Color</Text>
            <TextInput
              value={form.color}
              onChangeText={(value) => setForm((current) => ({ ...current, color: value }))}
              placeholder="Green"
              style={styles.input}
            />

            <Text style={styles.inputLabel}>Size</Text>
            <TextInput
              value={form.size}
              onChangeText={(value) => setForm((current) => ({ ...current, size: value }))}
              placeholder="2-person"
              style={styles.input}
            />

            <Text style={styles.inputLabel}>Category</Text>
            <View style={styles.conditionRow}>
              <Pressable
                onPress={() => {
                  setForm((current) => ({ ...current, category: '' }));
                  setIsAddingCategory(false);
                  setNewCategoryDraft('');
                }}
                style={[
                  styles.conditionChip,
                  !form.category ? styles.conditionChipActive : null,
                ]}
              >
                <Text
                  style={[
                    styles.conditionChipText,
                    !form.category ? styles.conditionChipTextActive : null,
                  ]}
                >
                  Not set
                </Text>
              </Pressable>
              {categoryOptions.map((category) => {
                const isSelected = normalizedSelectedCategory === category.toLowerCase();

                return (
                  <Pressable
                    key={category}
                    onPress={() => {
                      setForm((current) => ({ ...current, category }));
                      setIsAddingCategory(false);
                      setNewCategoryDraft('');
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
                      {category}
                    </Text>
                  </Pressable>
                );
              })}
              <Pressable
                onPress={() => setIsAddingCategory((current) => !current)}
                style={[
                  styles.conditionChip,
                  isAddingCategory ? styles.conditionChipActive : null,
                ]}
              >
                <Text
                  style={[
                    styles.conditionChipText,
                    isAddingCategory ? styles.conditionChipTextActive : null,
                  ]}
                >
                  +
                </Text>
              </Pressable>
            </View>
            {isAddingCategory ? (
              <View style={styles.addCategoryRow}>
                <TextInput
                  value={newCategoryDraft}
                  onChangeText={setNewCategoryDraft}
                  placeholder="Add category tag"
                  style={[styles.input, styles.addCategoryInput]}
                  onSubmitEditing={addCategoryToForm}
                  returnKeyType="done"
                />
                <Pressable style={styles.inlinePrimaryButton} onPress={addCategoryToForm}>
                  <Text style={styles.inlinePrimaryButtonText}>Add</Text>
                </Pressable>
              </View>
            ) : null}
            {categories.length === 0 ? (
              <Text style={styles.fieldHint}>No saved category tags yet.</Text>
            ) : null}

            <Text style={styles.inputLabel}>Condition</Text>
            <View style={styles.conditionRow}>
              {conditionOptions.map((option) => (
                <Pressable
                  key={option.value}
                  onPress={() =>
                    setForm((current) => ({ ...current, condition: option.value }))
                  }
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

            <Text style={styles.inputLabel}>Storage information</Text>
            <View style={styles.conditionRow}>
              <Pressable
                onPress={() => {
                  setForm((current) => ({ ...current, storageLocation: '' }));
                  setIsAddingStorageLocation(false);
                  setNewStorageLocationDraft('');
                }}
                style={[
                  styles.conditionChip,
                  !form.storageLocation ? styles.conditionChipActive : null,
                ]}
              >
                <Text
                  style={[
                    styles.conditionChipText,
                    !form.storageLocation ? styles.conditionChipTextActive : null,
                  ]}
                >
                  Not set
                </Text>
              </Pressable>
              {storageLocationOptions.map((storageLocation) => {
                const isSelected =
                  normalizedSelectedStorageLocation === storageLocation.toLowerCase();

                return (
                  <Pressable
                    key={storageLocation}
                    onPress={() => {
                      setForm((current) => ({ ...current, storageLocation }));
                      setIsAddingStorageLocation(false);
                      setNewStorageLocationDraft('');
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
                      {storageLocation}
                    </Text>
                  </Pressable>
                );
              })}
              <Pressable
                onPress={() => setIsAddingStorageLocation((current) => !current)}
                style={[
                  styles.conditionChip,
                  isAddingStorageLocation ? styles.conditionChipActive : null,
                ]}
              >
                <Text
                  style={[
                    styles.conditionChipText,
                    isAddingStorageLocation ? styles.conditionChipTextActive : null,
                  ]}
                >
                  +
                </Text>
              </Pressable>
            </View>
            {isAddingStorageLocation ? (
              <View style={styles.addCategoryRow}>
                <TextInput
                  value={newStorageLocationDraft}
                  onChangeText={setNewStorageLocationDraft}
                  placeholder="Add storage information"
                  style={[styles.input, styles.addCategoryInput]}
                  onSubmitEditing={addStorageLocationToForm}
                  returnKeyType="done"
                />
                <Pressable style={styles.inlinePrimaryButton} onPress={addStorageLocationToForm}>
                  <Text style={styles.inlinePrimaryButtonText}>Add</Text>
                </Pressable>
              </View>
            ) : null}
            {storageLocations.length === 0 ? (
              <Text style={styles.fieldHint}>No saved storage locations yet.</Text>
            ) : null}

            <Text style={styles.inputLabel}>Notes</Text>
            <TextInput
              value={form.notes}
              onChangeText={(value) => setForm((current) => ({ ...current, notes: value }))}
              placeholder="Missing one gas cartridge adapter"
              style={[styles.input, styles.multilineInput]}
              multiline
              textAlignVertical="top"
            />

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
        onRefresh={() => void loadItems()}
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
    <NavigationContainer ref={navigationRef}>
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
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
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
    gap: 12,
  },
  itemTitleBlock: {
    flex: 1,
    gap: 2,
  },
  itemIdentifier: {
    color: '#2563eb',
    fontSize: 13,
    fontWeight: '700',
  },
  itemTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
  },
  itemCondition: {
    color: '#2563eb',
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
