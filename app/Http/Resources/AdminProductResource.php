<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AdminProductResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'category_id' => $this->category_id,
            'name' => $this->name,
            'slug' => $this->slug,
            'sku' => $this->sku,
            'description' => $this->description,
            'brand' => $this->brand,
            'expires_at' => $this->expires_at?->format('Y-m-d'),
            'usage_instructions' => $this->usage_instructions,
            'price' => $this->price,
            'stock' => $this->stock,
            'unit' => $this->unit,
            'image_url' => $this->image_url,
            'is_active' => $this->is_active,
            'category' => CategoryResource::make($this->whenLoaded('category')),
        ];
    }
}
