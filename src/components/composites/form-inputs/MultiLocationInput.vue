<script setup lang="ts">
import { getOutsideInteractionSelectors } from '../../../utilities/outside-interaction'
import { computed, ref, type PropType } from 'vue'
import type { Coordinate, LocationOperations } from '../../../contracts/location'
import LocationInput from './LocationInput.vue'
import BaseInput from '../../inputs/BaseInput.vue'
import { commonProps } from '../../inputs/commonprops'
import {
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  IconButton,
} from '@southneuhof/loom-m3-vue'
import Icon from '../../base/Icon.vue'

const props = defineProps({
  ...commonProps,
  mapProvider: { type: String as PropType<'google' | 'openstreetmap'>, default: 'openstreetmap' },
  operations: { type: Object as PropType<LocationOperations>, required: true },
  addLabel: { type: String, default: 'Add location' },
  emptyLabel: { type: String, default: 'No locations added yet' },
})

const modelValue = defineModel<Coordinate[] | undefined>()
const emit = defineEmits<{ (event: 'validation:touch'): void }>()

const locations = computed(() => (Array.isArray(modelValue.value) ? modelValue.value : []))
const outsideInteractionSelectors = computed(() => [...getOutsideInteractionSelectors(), '.map-search'])
const tempLocation = ref<Coordinate | null | undefined>(undefined)

function openAdd() {
  tempLocation.value = undefined
}

function saveAdded(close: () => void) {
  if (!tempLocation.value) return
  modelValue.value = [...locations.value, { ...tempLocation.value }]
  tempLocation.value = undefined
  emit('validation:touch')
  close()
}

function openEdit(item: Coordinate) {
  tempLocation.value = { ...item }
}

function saveEdited(index: number, close: () => void) {
  if (!tempLocation.value) return
  modelValue.value = locations.value.map((item, current) => (current === index ? { ...tempLocation.value! } : item))
  tempLocation.value = undefined
  emit('validation:touch')
  close()
}

function removeAt(index: number) {
  if (props.disabled) return
  modelValue.value = locations.value.filter((_, current) => current !== index)
  emit('validation:touch')
}
</script>

<template>
  <BaseInput v-bind="props" v-slot="{ controlBindings }">
    <div :id="controlBindings.id" role="group" class="flex flex-col gap-3">
      <div v-if="!props.disabled">
        <Dialog @update:open="(value) => value ? openAdd() : tempLocation = undefined" v-slot="{ close }">
          <DialogTrigger as-child>
            <Button type="button" variant="outlined">
              <template #leading><Icon name="add" /></template>
              {{ props.addLabel }}
            </Button>
          </DialogTrigger>
          <DialogContent show-close class="min-w-0 max-h-[95vh]" :preserve-outside-interaction="outsideInteractionSelectors">
            <DialogHeader>
              <DialogTitle>{{ props.addLabel }}</DialogTitle>
              <DialogDescription>Select a location on the map and save.</DialogDescription>
            </DialogHeader>
            <LocationInput v-model="tempLocation" :operations="operations" :map-provider="mapProvider" />
            <DialogFooter>
              <div class="flex w-full justify-end gap-2">
                <Button type="button" variant="text" @click="close()">Cancel</Button>
                <Button type="button" :disabled="!tempLocation" @click="saveAdded(close)">Save</Button>
              </div>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      <div v-if="locations.length" class="flex flex-wrap gap-3">
        <div v-for="(item, index) in locations" :key="`${index}-${item.lat}-${item.lng}`" class="flex items-center gap-1">
          <Dialog @update:open="(value) => value ? openEdit(item) : tempLocation = undefined" v-slot="{ close }">
            <DialogTrigger as-child>
              <Card as="button" v-bind="{ type: 'button' }" variant="filled" :disabled="props.disabled" :interactive="!props.disabled" class="bg-surface-container-high max-w-fit flex-row items-center gap-2 px-3 py-2 text-sm tabular-nums">
                <Icon name="map-pin" />
                <span>{{ item.lat }}, {{ item.lng }}</span>
              </Card>
            </DialogTrigger>
            <DialogContent v-if="!props.disabled" show-close class="min-w-0 max-h-[95vh]" :preserve-outside-interaction="outsideInteractionSelectors">
              <DialogHeader>
                <DialogTitle>Edit location</DialogTitle>
                <DialogDescription>Update the selected coordinates and save.</DialogDescription>
              </DialogHeader>
              <LocationInput v-model="tempLocation" :operations="operations" :map-provider="mapProvider" />
              <DialogFooter>
                <div class="flex w-full justify-end gap-2">
                  <Button type="button" variant="text" @click="close()">Cancel</Button>
                  <Button type="button" :disabled="!tempLocation" @click="saveEdited(index, close)">Save</Button>
                </div>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <IconButton
            v-if="!props.disabled"
            type="button"
            variant="standard"
            tone="error"
            :ariaLabel="`Remove location ${index + 1}`"
            @click="removeAt(index)"
          >
            <Icon name="close" />
          </IconButton>
        </div>
      </div>
      <p v-else class="text-sm text-on-surface-variant">{{ props.emptyLabel }}</p>
    </div>
  </BaseInput>
</template>
