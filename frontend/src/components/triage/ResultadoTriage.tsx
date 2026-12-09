"use client";

import { Consulta } from "@/types";
import Semaforo from "./Semaforo";
import MedicosSugeridos from "./MedicosSugeridos";
import EspecialidadesAlternativas from "./EspecialidadesAlternativas";
import {
  AlertTriangle,
  CheckCircle,
  Stethoscope,
  RotateCcw,
  UserPlus,
  History,
  Mail,
} from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { esCasoComplejo } from "@/lib/triage";
import ConsultaRelacionadaAviso from "./ConsultaRelacionadaAviso";

interface ResultadoTriageProps {
  consulta: Consulta;
  onNuevaConsulta: () => void;
  /** Consultas que le quedan hoy (null si no se pudo saber) */
  restantes?: number | null;
}

export default function ResultadoTriage({
  consulta,
  onNuevaConsulta,
  restantes = null,
}: ResultadoTriageProps) {
  const especialidad = consulta.especialidad_sugerida;
  const medicosLista = consulta.medicos_sugeridos ?? [];
  const sintomasLista = consulta.rondas?.flatMap((r) => r.preguntas) ?? [];
  const nivelUrgencia = consulta.nivel_urgencia ?? "bajo";
  const { estaAutenticado, cargando: cargandoSesion } = useAuth();
  const esAnonimo = !cargandoSesion && !estaAutenticado;
  const casoComplejo = esCasoComplejo(consulta.motivo_derivacion);

  return (
    <div className="space-y-6">
      {/* Aviso de no diagnóstico — siempre visible y destacado */}
      <div className="flex items-start gap-3 bg-blue-50 border border-blue-200 rounded-xl p-4">
        <AlertTriangle className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
        <p className="text-sm text-blue-800">
          <span className="font-semibold">Orientación preliminar — </span>
          Este resultado NO constituye un diagnóstico médico. Solo un
          profesional de la salud puede diagnosticar y tratar enfermedades.
        </p>
      </div>

      {/* HU-066: aviso destacado de la última consulta del día, con acceso directo (CA-4) */}
      {restantes === 1 && (
        <div
          role="status"
          className="flex flex-col sm:flex-row sm:items-center gap-3 bg-amber-50 border-2 border-amber-300 rounded-xl p-4"
        >
          <div className="flex items-start gap-3 flex-1">
            <AlertTriangle className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-amber-800">
              <span className="font-semibold">
                Te queda 1 consulta disponible hoy.
              </span>{" "}
              Úsala cuando la necesites.
            </p>
          </div>
          <button
            type="button"
            onClick={onNuevaConsulta}
            className="text-sm font-semibold text-amber-800 underline hover:no-underline whitespace-nowrap self-start sm:self-auto"
          >
            Hacer mi última consulta
          </button>
        </div>
      )}

      {/* HU-011 CA-2 y HU-029 CA-2/CA-4: el caso complejo pide evaluación presencial */}
      {casoComplejo && (
        <div
          role="alert"
          className="flex items-start gap-3 bg-amber-50 border-2 border-amber-300 rounded-xl p-4"
        >
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-amber-900">
            <span className="font-semibold">
              Tu caso necesita una evaluación presencial.
            </span>{" "}
            Con lo que describiste no pudimos orientarte con seguridad: acude a
            un centro de salud para que un médico te revise en persona.
          </p>
        </div>
      )}

      {/* Semáforo de urgencia */}
      <Semaforo nivel={nivelUrgencia} />

      {/* Especialidad sugerida */}
      {especialidad && (
        <div className="bg-white rounded-xl border border-primary-100 p-5">
          <div className="flex items-center gap-3 mb-2">
            <Stethoscope className="w-6 h-6 text-primary" />
            <p className="font-semibold text-gray-900">Especialidad sugerida</p>
          </div>
          <p className="text-xl font-bold text-primary">
            {especialidad.nombre}
          </p>
          {especialidad.descripcion && (
            <p className="text-sm text-gray-500 mt-1">
              {especialidad.descripcion}
            </p>
          )}
          {/* HU-010 CA-5: el motivo de la derivación (también cuando es Medicina General) */}
          {consulta.motivo_derivacion && !casoComplejo && (
            <p className="text-sm text-gray-700 mt-3 bg-primary-100/40 rounded-lg px-3 py-2">
              <span className="font-medium">¿Por qué? </span>
              {consulta.motivo_derivacion}
            </p>
          )}
          <EspecialidadesAlternativas
            alternativas={consulta.especialidades_alternativas ?? []}
          />
        </div>
      )}

      {/* Mejora 3: si la IA la relacionó con una consulta anterior del paciente */}
      <ConsultaRelacionadaAviso consulta={consulta} />

      {/* Síntomas identificados */}
      {sintomasLista.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="font-semibold text-gray-900 mb-3">
            Información recopilada
          </p>
          <ul className="space-y-2">
            {sintomasLista.map((item) => (
              <li
                key={item.id_pr}
                className="flex items-start gap-2 text-sm text-gray-600"
              >
                <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0 mt-0.5" />
                <span>
                  {item.pregunta}:{" "}
                  <span className="font-medium text-gray-800">
                    {item.respuesta}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Médicos sugeridos (Mejora 2: su propio componente) */}
      <MedicosSugeridos
        medicos={medicosLista}
        especialidad={especialidad?.nombre}
      />

      {/* Aviso del correo con el resumen (HU-070) */}
      {consulta.correoEnviado === true && (
        <p className="flex items-center gap-2 text-sm text-green-700 bg-green-50 rounded-lg p-3">
          <Mail className="w-4 h-4 flex-shrink-0" />
          Te enviamos el resumen de esta consulta a tu correo.
        </p>
      )}
      {consulta.correoEnviado === false && estaAutenticado && (
        <p className="flex items-center gap-2 text-sm text-gray-600 bg-gray-50 rounded-lg p-3">
          <History className="w-4 h-4 flex-shrink-0" />
          Puedes ver tu resultado en el historial.
        </p>
      )}

      {/* Invitación a registrarse (HU-038): solo para anónimos */}
      {esAnonimo && (
        <div className="bg-primary-100 border border-primary/20 rounded-xl p-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
              <UserPlus className="w-5 h-5 text-white" />
            </div>
            <div className="flex-1">
              <p className="font-semibold text-primary">
                Regístrate para guardar tus consultas
              </p>
              <p className="text-sm text-gray-600 mt-1">
                Con una cuenta puedes ver tu historial cuando quieras y llevar
                el registro de tus consultas para tu próxima visita al médico.
              </p>
              <Link
                href="/registro"
                className="inline-flex items-center gap-2 mt-3 bg-primary text-white text-sm font-medium
                           py-2.5 px-5 rounded-lg hover:bg-primary-600 transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                Crear cuenta gratis
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Acciones */}
      <div className="flex flex-col sm:flex-row gap-3 pt-2">
        <button
          onClick={onNuevaConsulta}
          className="flex items-center justify-center gap-2 flex-1 border border-primary text-primary
                     font-medium py-3 px-6 rounded-lg hover:bg-primary-100 transition-colors"
        >
          <RotateCcw className="w-5 h-5" />
          Nueva consulta
        </button>
        {!cargandoSesion && estaAutenticado && (
          <Link
            href="/historial"
            className="flex items-center justify-center gap-2 flex-1 bg-primary text-white
                       font-medium py-3 px-6 rounded-lg hover:bg-primary-600 transition-colors"
          >
            <History className="w-5 h-5" />
            Ver mi historial
          </Link>
        )}
      </div>
    </div>
  );
}
