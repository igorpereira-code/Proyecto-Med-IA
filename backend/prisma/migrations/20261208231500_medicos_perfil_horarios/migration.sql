-- AlterTable
ALTER TABLE "Medico" ADD COLUMN     "anios_experiencia" INTEGER,
ADD COLUMN     "areas_atencion" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "formacion" VARCHAR(200),
ADD COLUMN     "idiomas" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "MedicoSugerido" ADD COLUMN     "areas_coincidentes" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "HorarioAtencion" (
    "id_horario" SERIAL NOT NULL,
    "id_medico" INTEGER NOT NULL,
    "dia_semana" INTEGER NOT NULL,
    "hora_inicio" VARCHAR(5) NOT NULL,
    "hora_fin" VARCHAR(5) NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HorarioAtencion_pkey" PRIMARY KEY ("id_horario")
);

-- CreateIndex
CREATE INDEX "HorarioAtencion_id_medico_activo_idx" ON "HorarioAtencion"("id_medico", "activo");

-- AddForeignKey
ALTER TABLE "HorarioAtencion" ADD CONSTRAINT "HorarioAtencion_id_medico_fkey" FOREIGN KEY ("id_medico") REFERENCES "Medico"("id_medico") ON DELETE RESTRICT ON UPDATE CASCADE;
